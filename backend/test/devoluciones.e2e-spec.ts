/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment,
   @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument --
   supertest tipa el cuerpo de las respuestas como any. */
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';

import { DetallePapeleta } from '../src/papeletas/entities/detalle-papeleta.entity';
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
    const detalle = (nombre: string): string =>
      body.papeleta.articulos.find((a: { nombre: string }) =>
        a.nombre.includes(nombre),
      ).id;
    return { id: body.papeleta.id as string, detalle };
  }

  async function prestar(practica: number, pedido: Record<string, number>) {
    const p = await solicitar(practica, pedido);
    await encargado.post(`almacen/papeletas/${p.id}/entregar`).expect(200);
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
    // El trigger impide cambiar un plazo ya fijado: solo la prueba lo desactiva.
    await db.query(
      'ALTER TABLE detalle_papeleta DISABLE TRIGGER "TRG_detalle_papeleta_inmutable"',
    );
    await db.query(
      `UPDATE detalle_papeleta SET fecha_limite_devolucion =
         fecha_limite_devolucion - $2 * interval '1 hour' WHERE id_solicitud = $1`,
      [id, horas],
    );
    await db.query(
      'ALTER TABLE detalle_papeleta ENABLE TRIGGER "TRG_detalle_papeleta_inmutable"',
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
    // Cada prueba usa una práctica distinta: solo se admite una papeleta por
    // práctica, y las del seed no alcanzan.
    const { idMateria } = (await docente.get('docente/practicas')).body
      .practicas[0];
    for (const numero of [90, 91]) {
      await docente
        .post('docente/practicas', { idMateria, numero, nombre: 'Extra' })
        .expect(201);
    }
    practicas = (await tecnologo.get('alumno/practicas')).body.practicas;
  });

  afterAll(() => terminarApp(app));

  it('reserva las operaciones del almacén a su personal', async () => {
    for (const cliente of [tecnologo, docente]) {
      await cliente.get('almacen/papeletas').expect(403);
      await cliente.get('almacen/prestamos').expect(403);
      await cliente.get('almacen/adeudos').expect(403);
      await cliente
        .post(`almacen/papeletas/${randomUUID()}/entregar`)
        .expect(403);
    }
  });

  it('entrega desde la cola, registra al responsable y consume el jti', async () => {
    const p = await solicitar(0, { Vaso: 2 });

    const cola = await encargado.get('almacen/papeletas').expect(200);
    const enCola = cola.body.papeletas.find(
      (x: { id: string }) => x.id === p.id,
    );
    expect(enCola.persona.numeroRegistro).toBe('DEMO-T001');
    expect(JSON.stringify(cola.body)).not.toContain('jti');

    await encargado
      .post(`almacen/papeletas/${randomUUID()}/entregar`)
      .expect(404);
    await encargado.post(`almacen/papeletas/${p.id}/entregar`).expect(200);
    await encargado.post(`almacen/papeletas/${p.id}/entregar`).expect(422);

    const [fila] = await db.query(
      `SELECT u.correo, t.estado, s.fecha_entrega_real IS NOT NULL AS con_fecha
       FROM solicitudes_prestamo s
       JOIN usuarios u ON u.id_usuario = s.id_entrego
       JOIN tokens_autorizacion t ON t.id_solicitud = s.id_solicitud
       WHERE s.id_solicitud = $1`,
      [p.id],
    );
    expect(fila).toEqual({
      correo: 'encargado@motpi.test',
      estado: 'CONSUMED',
      con_fecha: true,
    });
  });

  it('guarda el plazo de cada material y solo permite fijarlo una vez', async () => {
    const p = await prestar(5, { Bureta: 1, Vaso: 1, 'Papel filtro': 1 });
    const { papeleta } = (await tecnologo.get(`alumno/papeletas/${p.id}`)).body;
    const horas = (nombre: string) => {
      const { fechaLimiteDevolucion } = papeleta.articulos.find(
        (a: { nombre: string }) => a.nombre.includes(nombre),
      );
      return (
        fechaLimiteDevolucion &&
        (new Date(fechaLimiteDevolucion).getTime() -
          new Date(papeleta.fechaEntregaReal).getTime()) /
          HORA
      );
    };
    expect([horas('Bureta'), horas('Vaso'), horas('Papel')]).toEqual([
      24,
      72,
      null,
    ]);
    await expect(
      db.query(
        `UPDATE detalle_papeleta SET fecha_limite_devolucion = now() + interval '9 days'
         WHERE id_detalle = $1`,
        [p.detalle('Vaso')],
      ),
    ).rejects.toThrow('inmutable');
    await devolver(
      p.id,
      revisado(p.detalle('Bureta'), { buenas: 1 }),
      revisado(p.detalle('Vaso'), { buenas: 1 }),
    ).expect(200);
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
    const estados = async () => {
      const { papeleta } = (await tecnologo.get(`alumno/papeletas/${p.id}`))
        .body;
      return papeleta.articulos
        .find((a: { id: string }) => a.id === vaso)
        .estados.map((e: { estado: string; cantidad: number }) => [
          e.estado,
          e.cantidad,
        ])
        .sort();
    };
    expect(await estados()).toEqual([
      ['DEVUELTO_OK', 2],
      ['PENDIENTE', 3],
    ]);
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

    expect(await estados()).toEqual([
      ['DEVUELTO_OK', 1],
      ['DEVUELTO_OK', 2],
      ['PERDIDO', 1],
      ['SIN_LIMPIAR', 1],
    ]);
    // Cada registro conserva responsable y referencia al jti de la entrega.
    const [{ completos }] = await db.query(
      `SELECT bool_and(v.id_recibio IS NOT NULL AND v.jti = t.jti
                AND t.estado = 'CONSUMED') AS completos
       FROM devoluciones_detalle v
       JOIN detalle_papeleta d ON d.id_detalle = v.id_detalle
       JOIN tokens_autorizacion t ON t.id_solicitud = d.id_solicitud
       WHERE d.id_solicitud = $1`,
      [p.id],
    );
    expect(completos).toBe(true);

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

  it('no genera adeudo por un consumible, aunque se intente directamente', async () => {
    const { GeneracionAdeudosService } =
      await import('../src/papeletas/generacion-adeudos.service.js');
    const p = await prestar(6, { 'Papel filtro': 1 });
    const detalle = await db.getRepository(DetallePapeleta).findOneOrFail({
      where: { id_detalle: p.detalle('Papel filtro') },
      relations: { material: true, solicitud: { usuario: true } },
    });
    const creado = await app.get(GeneracionAdeudosService).generar(
      {
        solicitud: detalle.solicitud,
        detalle,
        tipo: 'PERDIDA',
        cantidad: 1,
        descripcion: 'Intento directo.',
        idResponsable: null,
      },
      db.manager,
    );
    expect(creado).toBe(false);
    expect(await misAdeudos(await folio(p.id))).toEqual([]);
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
    // Una sola justificación en la bitácora, sin responsable: fue el sistema.
    const bitacora = await db.query(
      `SELECT id_usuario, justificacion FROM auditoria_motpi
       WHERE origen = 'GENERACION_ADEUDO' AND id_solicitud = $1`,
      [p.id],
    );
    expect(bitacora).toHaveLength(1);
    expect(bitacora[0].id_usuario).toBeNull();
    expect(bitacora[0].justificacion).toContain('24 horas');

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
    await encargado.post(`almacen/papeletas/${p.id}/entregar`).expect(200);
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
