/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment,
   @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument --
   supertest tipa el cuerpo de las respuestas como any. */
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';

import {
  HORA,
  entrar,
  entregaValida,
  iniciarApp,
  revisado,
  terminarApp,
} from './ayudas';

type Cliente = Awaited<ReturnType<typeof entrar>>;

describe('Entrega y devolución (e2e con PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let tecnologo: Cliente;
  let ingeniero: Cliente;
  let docente: Cliente;
  let encargado: Cliente;
  let practicas: { id: string; docentes: { id: string }[] }[];

  const catalogo = async () =>
    (await tecnologo.get('alumno/catalogo')).body.articulos as {
      id: string;
      tipo: string;
      nombre: string;
      disponible: number;
    }[];
  const disponible = async (texto: string) =>
    (await catalogo()).find((a) => a.nombre.includes(texto))!.disponible;

  /** Envía una papeleta del tecnólogo y devuelve también su comprobante. */
  async function solicitar(practica: number, pedido: Record<string, number>) {
    const articulos = await catalogo();
    const { body } = await tecnologo
      .post('alumno/papeletas', {
        idPractica: practicas[practica].id,
        idDocente: practicas[practica].docentes[0].id,
        fechaEntrega: entregaValida('10:00'),
        articulos: Object.entries(pedido).map(([nombre, cantidad]) => {
          const a = articulos.find((x) => x.nombre.includes(nombre))!;
          return { tipo: a.tipo, id: a.id, cantidad };
        }),
      })
      .expect(201);
    expect(body.papeleta.estado).toBe('AUTORIZADA');
    const { jwt } = (
      await tecnologo.get(`alumno/papeletas/${body.papeleta.id}/comprobante`)
    ).body;
    const detalle = (nombre: string): string =>
      body.papeleta.articulos.find((a: { nombre: string }) =>
        a.nombre.includes(nombre),
      ).id;
    return { id: body.papeleta.id as string, jwt: jwt as string, detalle };
  }

  async function prestar(practica: number, pedido: Record<string, number>) {
    const p = await solicitar(practica, pedido);
    await encargado
      .post('almacen/papeletas/entregar', { token: p.jwt })
      .expect(200);
    return p;
  }

  const devolver = (id: string, ...articulos: object[]) =>
    encargado.post(`almacen/papeletas/${id}/devolver`, { articulos });

  /** Simula que la entrega ocurrió hace más tiempo. */
  const retroceder = async (id: string, horas: number) => {
    await db.query(
      `UPDATE solicitudes_prestamo SET fecha_entrega_real =
         fecha_entrega_real - $2 * interval '1 hour' WHERE id_solicitud = $1`,
      [id, horas],
    );
    await db.query(
      `UPDATE prestamos SET fecha_entrega = fecha_entrega - $2 * interval '1 hour',
         fecha_devolucion_prevista = fecha_devolucion_prevista - $2 * interval '1 hour'
       WHERE id_solicitud = $1`,
      [id, horas],
    );
  };

  const misAdeudos = async (folioDe: string) =>
    (await tecnologo.get('alumno/adeudos')).body.adeudos.filter(
      (a: { folio: string }) => a.folio === folioDe,
    ) as {
      id: string;
      tipo: string;
      cantidad: number;
      estado: string;
      material: string;
    }[];
  const folio = async (id: string): Promise<string> =>
    (await tecnologo.get(`alumno/papeletas/${id}`)).body.papeleta.folio;

  beforeAll(async () => {
    app = await iniciarApp();
    db = app.get(DataSource);
    tecnologo = await entrar(app, 'tecnologo@motpi.test');
    ingeniero = await entrar(app, 'ingeniero@motpi.test');
    docente = await entrar(app, 'docente1@motpi.test');
    encargado = await entrar(app, 'encargado@motpi.test');
    practicas = (await tecnologo.get('alumno/practicas')).body.practicas;
  });

  afterAll(() => terminarApp(app));

  it('reserva las operaciones del almacén a su personal', async () => {
    for (const cliente of [tecnologo, docente]) {
      await cliente.get('almacen/papeletas').expect(403);
      await cliente.get('almacen/prestamos').expect(403);
      await cliente.get('almacen/adeudos').expect(403);
      await cliente.post('almacen/papeletas/verificar').expect(403);
    }
  });

  it('identifica el comprobante sin gastarlo ni exponer el jti', async () => {
    const p = await solicitar(0, { Vaso: 2 });

    const cola = await encargado.get('almacen/papeletas').expect(200);
    const enCola = cola.body.papeletas.find(
      (x: { id: string }) => x.id === p.id,
    );
    expect(enCola.persona.numeroRegistro).toBe('DEMO-T001');
    expect(JSON.stringify(cola.body)).not.toContain('jti');

    for (let i = 0; i < 2; i++) {
      const { body } = await encargado
        .post('almacen/papeletas/verificar', { token: p.jwt })
        .expect(200);
      expect(body.papeleta).toMatchObject({ id: p.id, tokenEstado: 'ISSUED' });
      expect(body.papeleta.token).toBeUndefined();
    }
    await encargado
      .post('almacen/papeletas/entregar', { token: p.jwt })
      .expect(200);
    const usado = await encargado
      .post('almacen/papeletas/verificar', { token: p.jwt })
      .expect(409);
    expect(usado.body.message).toContain('ya se usó');
  });

  it('recibe por partes y con piezas en distinto estado', async () => {
    const antes = await disponible('Vaso');
    const p = await prestar(1, { Vaso: 5, 'Papel filtro': 2 });
    const vaso = p.detalle('Vaso');

    const parcial = await devolver(p.id, revisado(vaso, { buenas: 2 })).expect(
      200,
    );
    expect(parcial.body).toMatchObject({
      completa: false,
      piezasPendientes: 3,
    });
    expect(await disponible('Vaso')).toBe(antes - 3);

    // Ni de más, ni consumibles, ni daños sin describir, ni vacía.
    await devolver(p.id, revisado(vaso, { buenas: 4 })).expect(422);
    const consumible = await devolver(
      p.id,
      revisado(p.detalle('Papel filtro'), { buenas: 1 }),
    ).expect(422);
    expect(consumible.body.message).toContain('consumibles');
    await devolver(p.id, revisado(vaso, { danadas: 1 })).expect(400);
    await devolver(p.id, revisado(vaso, {})).expect(400);
    await devolver(p.id, revisado(vaso, { buenas: -1 })).expect(400);

    const final = await devolver(
      p.id,
      revisado(vaso, {
        buenas: 1,
        sucias: 1,
        perdidas: 1,
        observaciones: 'Uno no apareció',
      }),
    ).expect(200);
    expect(final.body).toMatchObject({ completa: true, adeudosGenerados: 2 });
    expect(await disponible('Vaso')).toBe(antes - 2);

    const { papeleta } = (await tecnologo.get(`alumno/papeletas/${p.id}`)).body;
    expect(papeleta.estado).toBe('DEVUELTA');
    expect(papeleta.prestamo.estado).toBe('DEVUELTO');
    await devolver(p.id, revisado(vaso, { buenas: 1 })).expect(422);

    const adeudos = await misAdeudos(papeleta.folio);
    expect(adeudos.map((a) => [a.tipo, a.cantidad]).sort()).toEqual([
      ['LIMPIEZA', 1],
      ['PERDIDA', 1],
    ]);
    // Cada intento quedó auditado, también los rechazados por el motor.
    const [{ permitidos, denegados }] = await db.query(
      `SELECT count(*) FILTER (WHERE decision = 'PERMITIDO')::int AS permitidos,
              count(*) FILTER (WHERE decision = 'DENEGADO')::int AS denegados
       FROM auditoria_motpi
       WHERE origen = 'DEVOLUCION_MATERIAL' AND id_solicitud = $1`,
      [p.id],
    );
    expect([permitidos, denegados]).toEqual([2, 3]);
  });

  it('no recibe dos veces las mismas piezas', async () => {
    const antes = await disponible('Matraz');
    const p = await prestar(2, { Matraz: 2 });
    const respuestas = await Promise.all(
      Array.from({ length: 4 }, () =>
        devolver(p.id, revisado(p.detalle('Matraz'), { buenas: 2 })),
      ),
    );
    expect(respuestas.map((r) => r.status).sort()).toEqual([
      200, 422, 422, 422,
    ]);
    expect(await disponible('Matraz')).toBe(antes);
  });

  it('genera el adeudo al vencer el plazo de cada material', async () => {
    // Bureta: 24 h. Los demás materiales tienen un plazo mayor.
    const p = await prestar(3, { Bureta: 2, Vaso: 1, 'Papel filtro': 1 });
    const suFolio = await folio(p.id);
    expect(await misAdeudos(suFolio)).toEqual([]);

    await retroceder(p.id, 25);
    // Consultas simultáneas no deben duplicar el adeudo.
    await Promise.all([1, 2, 3].map(() => misAdeudos(suFolio)));
    let adeudos = await misAdeudos(suFolio);
    expect(adeudos).toHaveLength(1);
    expect(adeudos[0]).toMatchObject({ tipo: 'NO_DEVUELTO', cantidad: 2 });
    expect(adeudos[0].material).toContain('Bureta');

    // No se liquida a mano: el material sigue fuera del almacén.
    await encargado
      .post(`almacen/adeudos/${adeudos[0].id}/liquidar`, { nota: 'x' })
      .expect(422);

    const parcial = revisado(p.detalle('Bureta'), { buenas: 1 });
    await devolver(p.id, parcial).expect(200);
    adeudos = await misAdeudos(suFolio);
    expect(adeudos[0]).toMatchObject({ cantidad: 1, estado: 'PENDIENTE' });

    await devolver(p.id, parcial).expect(200);
    adeudos = await misAdeudos(suFolio);
    expect(adeudos[0].estado).toBe('LIQUIDADO');

    // Entregada la bureta, el préstamo toma el plazo del vaso y no está vencido.
    const { papeletas } = (await encargado.get('almacen/prestamos')).body;
    const prestamo = papeletas.find((x: { id: string }) => x.id === p.id);
    expect(prestamo.prestamo.vencido).toBe(false);

    // Pasadas 72 h vence todo lo retornable; el consumible nunca.
    await retroceder(p.id, 72);
    adeudos = await misAdeudos(suFolio);
    expect(
      adeudos.filter((a) => a.estado === 'PENDIENTE').map((a) => a.material),
    ).toEqual([expect.stringContaining('Vaso')]);
  });

  it('ningún préstamo supera las 72 horas', async () => {
    const p = await solicitar(4, { Vaso: 1 });
    const { papeleta } = (await tecnologo.get(`alumno/papeletas/${p.id}`)).body;
    expect(papeleta.prestamo).toBeNull();
    await encargado
      .post('almacen/papeletas/entregar', { token: p.jwt })
      .expect(200);
    const { prestamo } = (await tecnologo.get(`alumno/papeletas/${p.id}`)).body
      .papeleta;
    expect(
      new Date(prestamo.fechaLimite).getTime() -
        new Date(prestamo.fechaEntrega).getTime(),
    ).toBeLessThanOrEqual(72 * HORA);
  });

  it('liquida un adeudo una sola vez, con nota y responsable', async () => {
    const { adeudos } = (await encargado.get('almacen/adeudos')).body;
    const perdida = adeudos.find((a: { tipo: string }) => a.tipo === 'PERDIDA');
    expect(perdida.persona.numeroRegistro).toBe('DEMO-T001');
    const antes = await disponible('Vaso');
    const ruta = `almacen/adeudos/${perdida.id}/liquidar`;

    await encargado.post(ruta, { nota: '   ' }).expect(400);
    const intentos = await Promise.all(
      [1, 2, 3].map(() => encargado.post(ruta, { nota: 'Trajo uno nuevo' })),
    );
    expect(intentos.filter((r) => r.status === 200)).toHaveLength(1);
    expect(intentos.every((r) => r.status < 500)).toBe(true);
    expect(await disponible('Vaso')).toBe(antes + 1);

    const [fila] = await db.query(
      `SELECT u.correo, a.nota_liquidacion AS nota FROM adeudos a
       JOIN usuarios u ON u.id_usuario = a.id_liquido WHERE a.id_adeudo = $1`,
      [perdida.id],
    );
    expect(fila).toEqual({
      correo: 'encargado@motpi.test',
      nota: 'Trajo uno nuevo',
    });
  });

  it('registra la huella una sola vez', async () => {
    const { id } = (await docente.get('docente/perfil')).body.perfil;
    await tecnologo.post(`almacen/usuarios/${id}/huella`).expect(403);
    await encargado.post(`almacen/usuarios/${id}/huella`).expect(200);
    await encargado.post(`almacen/usuarios/${id}/huella`).expect(409);
    expect(
      (await docente.get('docente/perfil')).body.perfil.biometriaRegistrada,
    ).toBe(true);
  });

  it('audita la cancelación automática por tolerancia', async () => {
    const { articulos } = (await ingeniero.get('alumno/catalogo')).body;
    const vaso = articulos.find((a: { nombre: string }) =>
      a.nombre.includes('Vaso'),
    );
    const suyas = (await ingeniero.get('alumno/practicas')).body.practicas;
    const { papeleta } = (
      await ingeniero
        .post('alumno/papeletas', {
          idPractica: suyas[0].id,
          idDocente: suyas[0].docentes[0].id,
          fechaEntrega: entregaValida('16:00'),
          articulos: [{ tipo: vaso.tipo, id: vaso.id, cantidad: 1 }],
        })
        .expect(201)
    ).body;
    await db.query(
      `UPDATE solicitudes_prestamo SET fecha_entrega_programada = now() - interval '16 minutes',
         fecha_limite_tolerancia = now() - interval '1 minute' WHERE id_solicitud = $1`,
      [papeleta.id],
    );
    await encargado.get('almacen/papeletas').expect(200);
    const filas = await db.query(
      `SELECT justificacion FROM auditoria_motpi
       WHERE origen = 'CANCELACION_TOLERANCIA' AND id_solicitud = $1`,
      [papeleta.id],
    );
    expect(filas).toHaveLength(1);
    expect(filas[0].justificacion).toContain('15 minutos');
  });
});
