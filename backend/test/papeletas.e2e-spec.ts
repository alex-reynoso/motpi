/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment,
   @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument --
   supertest tipa el cuerpo de las respuestas como any. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';

import { PASSWORD_DEMO } from '../src/seeds/seed-alumnos';
import { prepararBaseDePrueba } from './base-de-prueba';

const HORA = 3_600_000;

/** Próxima fecha a la hora indicada (UTC-6), con más de 24 h de margen. */
function entregaValida(hora: string): string {
  const dia = new Date(Date.now() + 48 * HORA - 6 * HORA)
    .toISOString()
    .slice(0, 10);
  return new Date(`${dia}T${hora}:00-06:00`).toISOString();
}

describe('Papeletas de alumno (e2e con PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let tecnologo: string;
  let ingeniero: string;
  let encargado: string;
  let practicas: { id: string; docentes: { id: string }[] }[];
  let articulos: {
    id: string;
    tipo: string;
    nombre: string;
    disponible: number;
  }[];

  const como = (token: string) => ({
    get: (ruta: string) =>
      request(app.getHttpServer())
        .get(`/api/v1/${ruta}`)
        .auth(token, { type: 'bearer' }),
    post: (ruta: string, cuerpo: object = {}) =>
      request(app.getHttpServer())
        .post(`/api/v1/${ruta}`)
        .auth(token, { type: 'bearer' })
        .send(cuerpo),
    patch: (ruta: string, cuerpo: object) =>
      request(app.getHttpServer())
        .patch(`/api/v1/${ruta}`)
        .auth(token, { type: 'bearer' })
        .send(cuerpo),
  });
  const buscar = (texto: string) =>
    articulos.find((a) => a.nombre.includes(texto))!;
  const pedir = (texto: string, cantidad: number) => ({
    tipo: buscar(texto).tipo,
    id: buscar(texto).id,
    cantidad,
  });
  const papeleta = (
    practica: number,
    renglones: object[],
    fechaEntrega = entregaValida('10:00'),
  ) => ({
    idPractica: practicas[practica].id,
    idDocente: practicas[practica].docentes[0].id,
    fechaEntrega,
    articulos: renglones,
  });
  const disponible = async (texto: string) => {
    const { body } = await como(tecnologo).get('alumno/catalogo');
    return body.articulos.find((a: { nombre: string }) =>
      a.nombre.includes(texto),
    ).disponible as number;
  };
  const contar = async (sql: string) =>
    Number((await db.query(`SELECT count(*) AS n FROM ${sql}`))[0].n);

  beforeAll(async () => {
    await prepararBaseDePrueba();
    // Importación diferida: la configuración se lee al cargar el módulo.
    const { AppModule } = await import('../src/app.module.js');
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    db = app.get(DataSource);

    const entrar = async (correo: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ correo, password: PASSWORD_DEMO })
          .expect(201)
      ).body.access_token as string;
    tecnologo = await entrar('tecnologo@motpi.test');
    ingeniero = await entrar('ingeniero@motpi.test');
    encargado = await entrar('encargado@motpi.test');

    practicas = (await como(tecnologo).get('alumno/practicas')).body.practicas;
    articulos = (await como(tecnologo).get('alumno/catalogo')).body.articulos;
  });

  afterAll(() => app?.close());

  it('sincroniza las tablas sin perder índices, CHECK ni valores por defecto', async () => {
    // La aplicación ya sincronizó al arrancar: no debe quedar nada por cambiar.
    const cambios = await db.driver.createSchemaBuilder().log();
    expect(cambios.upQueries.map((q) => q.query)).toEqual([]);
    expect(
      await contar(
        "pg_indexes WHERE indexname = 'UQ_papeleta_vigente_por_practica' AND indexdef LIKE '%WHERE%'",
      ),
    ).toBe(1);
    expect(
      await contar(
        "pg_trigger WHERE tgname = 'TRG_detalle_papeleta_inmutable'",
      ),
    ).toBe(1);
  });

  it('incluye jti en la sesión y expone el perfil académico', async () => {
    const datos = JSON.parse(
      Buffer.from(tecnologo.split('.')[1], 'base64url').toString(),
    );
    expect(datos.jti).toMatch(/^[0-9a-f-]{36}$/);

    const { body } = await como(tecnologo).get('alumno/perfil').expect(200);
    expect(body.perfil).toMatchObject({
      rol: 'ALUMNO',
      nivelCarrera: 'TECNOLOGO',
      numeroRegistro: 'DEMO-T001',
    });
    expect(body.perfil.docentes).toHaveLength(2);
    expect(body.reglas.horario.inicio).toBe('07:30');
  });

  it('separa permisos por rol y protege el inventario', async () => {
    await como(encargado).get('alumno/perfil').expect(403);
    await como(tecnologo).post('almacen/papeletas/entregar', {}).expect(403);
    await como(tecnologo).post('reactivos', { nombre: 'X' }).expect(403);
    await como(tecnologo).post('lotes', {}).expect(403);
    await como(tecnologo).post('pesajes', {}).expect(403);
    // Leer sigue permitido y los demás roles conservan su acceso original.
    await como(tecnologo).get('reactivos').expect(200);
    await como(encargado).post('pesajes', {}).expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/alumno/catalogo')
      .expect(401);
  });

  it('muestra la ficha GHS y encuentra artículos por QR', async () => {
    const { body } = await como(tecnologo)
      .get('alumno/catalogo/qr/rea-demo-hcl')
      .expect(200);
    expect(body.articulo.seguridad).toMatchObject({
      numeroCas: '7647-01-0',
      pictogramas: ['GHS05', 'GHS07'],
    });
    // FEFO: primero el que caduca antes, aunque haya entrado después.
    expect(
      body.articulo.lotes.disponibles.map((l: { codigo: string }) => l.codigo),
    ).toEqual(['DEMO-HCL-A', 'DEMO-HCL-B']);
    await como(tecnologo).get('alumno/catalogo/qr/NO-EXISTE').expect(404);
  });

  it('valida sin guardar, pero deja auditoría', async () => {
    const antes = await contar('auditoria_motpi');
    const { body } = await como(tecnologo)
      .post(
        'alumno/papeletas/validar',
        papeleta(0, [pedir('sulfúrico', 5)], entregaValida('16:00')),
      )
      .expect(200);

    expect(body.decision).toBe('DENEGADO');
    expect(body.justificacion).toContain('07:30 a 14:30');
    expect(body.justificacion).toContain('exclusivo para docentes');
    expect(await contar('auditoria_motpi')).toBe(antes + 1);
    expect(await contar("solicitudes_prestamo WHERE tipo = 'PAPELETA'")).toBe(
      0,
    );
  });

  it('completa el ciclo: enviar, entregar una sola vez, devolver y adeudar', async () => {
    const { body } = await como(tecnologo)
      .post(
        'alumno/papeletas',
        papeleta(0, [
          pedir('clorhídrico', 1200),
          pedir('Bureta', 2),
          pedir('Vaso', 3),
          pedir('Papel filtro', 5),
        ]),
      )
      .expect(201);
    const p = body.papeleta;
    expect(p.estado).toBe('AUTORIZADA');
    // 1200 mL superan el primer lote: se reparte en orden FEFO.
    const hcl = p.articulos.find((a: { nombre: string }) =>
      a.nombre.includes('clorhídrico'),
    );
    expect(
      hcl.lotes
        .map((l: { codigo: string; cantidad: number }) => [
          l.codigo,
          l.cantidad,
        ])
        .sort(),
    ).toEqual([
      ['DEMO-HCL-A', 1000],
      ['DEMO-HCL-B', 200],
    ]);
    // Apartado: ya no está disponible, pero el lote físico sigue igual.
    expect(await disponible('clorhídrico')).toBe(2300);
    expect(await disponible('Bureta')).toBe(6);
    expect(
      await contar(
        `lotes WHERE codigo = 'DEMO-HCL-A' AND "existenciaActual" = 1000`,
      ),
    ).toBe(1);

    // Duplicidad e inmutabilidad.
    const otra = await como(tecnologo)
      .post('alumno/papeletas', papeleta(0, [pedir('Vaso', 1)]))
      .expect(201);
    expect(otra.body.papeleta.estado).toBe('DENEGADA');
    expect(otra.body.papeleta.decision.justificacion).toContain(p.folio);
    await como(tecnologo)
      .patch(`alumno/papeletas/${p.id}`, { articulos: [pedir('Vaso', 9)] })
      .expect(422);
    await expect(
      db.query(
        'UPDATE detalle_papeleta SET cantidad = 99 WHERE id_solicitud = $1',
        [p.id],
      ),
    ).rejects.toThrow('inmutable');

    // Otro alumno no puede verla.
    await como(ingeniero).get(`alumno/papeletas/${p.id}`).expect(404);
    await como(ingeniero)
      .get(`alumno/papeletas/${p.id}/comprobante`)
      .expect(404);

    const { jwt } = (
      await como(tecnologo)
        .get(`alumno/papeletas/${p.id}/comprobante`)
        .expect(200)
    ).body;
    await como(encargado)
      .post(`almacen/papeletas/${p.id}/preparar`)
      .expect(200);

    // El endpoint público no puede gastar el token, ni una huella rechazada.
    await request(app.getHttpServer())
      .post('/api/v1/motpi/consume-token')
      .send({ token: jwt })
      .expect(400);
    await como(encargado)
      .post('almacen/papeletas/entregar', {
        token: jwt,
        simularHuellaValida: false,
      })
      .expect(422);

    // Cinco entregas simultáneas con el mismo token: solo una procede.
    const intentos = await Promise.all(
      Array.from({ length: 5 }, () =>
        como(encargado).post('almacen/papeletas/entregar', { token: jwt }),
      ),
    );
    expect(intentos.filter((r) => r.status === 200)).toHaveLength(1);
    expect(intentos.every((r) => r.status < 500)).toBe(true);
    expect(
      await contar(
        `tokens_autorizacion WHERE jti = '${p.token.jti}' AND estado = 'CONSUMED'`,
      ),
    ).toBe(1);
    expect(
      await contar(
        `lotes WHERE codigo = 'DEMO-HCL-A' AND "existenciaActual" = 0`,
      ),
    ).toBe(1);
    expect(
      await contar(
        `lotes WHERE codigo = 'DEMO-HCL-B' AND "existenciaActual" = 2300`,
      ),
    ).toBe(1);

    // El préstamo usa el plazo más corto: la bureta, 24 h.
    const prestada = (await como(tecnologo).get(`alumno/papeletas/${p.id}`))
      .body.papeleta;
    expect(prestada.estado).toBe('ENTREGADA');
    expect(
      new Date(prestada.prestamo.fechaLimite).getTime() -
        new Date(prestada.prestamo.fechaEntrega).getTime(),
    ).toBe(24 * HORA);
    const usado = await como(tecnologo)
      .get(`alumno/papeletas/${p.id}/comprobante`)
      .expect(200);
    expect(usado.body.jwt).toBeNull();

    // Devolución: una bureta dañada genera adeudo; los consumibles no cuentan.
    const detalle = (n: string) =>
      prestada.articulos.find((a: { nombre: string }) => a.nombre.includes(n))
        .id;
    await como(encargado)
      .post(`almacen/papeletas/${p.id}/devolver`, {
        articulos: [{ idDetalle: detalle('Bureta'), condicion: 'BUENO' }],
      })
      .expect(400);
    await como(encargado)
      .post(`almacen/papeletas/${p.id}/devolver`, {
        articulos: [
          {
            idDetalle: detalle('Bureta'),
            condicion: 'DANADO',
            cantidadAfectada: 1,
            observaciones: 'Punta rota',
          },
          { idDetalle: detalle('Vaso'), condicion: 'BUENO' },
        ],
      })
      .expect(200);
    expect(await disponible('Bureta')).toBe(7);
    expect(await disponible('Vaso')).toBe(30);
    expect(await disponible('Papel filtro')).toBe(195);

    const { adeudos, pendientes } = (
      await como(tecnologo).get('alumno/adeudos')
    ).body;
    expect(pendientes).toBe(1);
    expect(adeudos[0]).toMatchObject({
      tipo: 'DANO',
      cantidad: 1,
      folio: p.folio,
    });
    await como(encargado)
      .post(`almacen/adeudos/${adeudos[0].id}/liquidar`)
      .expect(200);
    await como(encargado)
      .post(`almacen/adeudos/${adeudos[0].id}/liquidar`)
      .expect(400);
    expect(await disponible('Bureta')).toBe(8);
  });

  it('autoriza solo una de dos papeletas simultáneas para la misma práctica', async () => {
    const envios = await Promise.all(
      [1, 2].map(() =>
        como(tecnologo).post(
          'alumno/papeletas',
          papeleta(1, [pedir('Vaso', 1)]),
        ),
      ),
    );
    expect(envios.map((r) => r.body.papeleta?.estado).sort()).toEqual([
      'AUTORIZADA',
      'DENEGADA',
    ]);
  });

  it('no aparta la misma existencia para dos alumnos', async () => {
    const [a, b] = await Promise.all([
      como(tecnologo).post(
        'alumno/papeletas',
        papeleta(2, [pedir('Etanol', 400)]),
      ),
      como(ingeniero).post(
        'alumno/papeletas',
        papeleta(2, [pedir('Etanol', 400)], entregaValida('16:00')),
      ),
    ]);
    expect([a, b].map((r) => r.body.papeleta?.estado).sort()).toEqual([
      'AUTORIZADA',
      'DENEGADA',
    ]);
    expect(await disponible('Etanol')).toBe(200);
  });

  it('cancela a los 15 minutos, libera material, revoca el token y permite reintentar', async () => {
    const antes = await disponible('Matraz');
    const { body } = await como(ingeniero)
      .post(
        'alumno/papeletas',
        papeleta(
          3,
          [pedir('Matraz', 4), pedir('Acetona', 50)],
          entregaValida('16:00'),
        ),
      )
      .expect(201);
    const { id, token } = body.papeleta;
    const { jwt } = (
      await como(ingeniero).get(`alumno/papeletas/${id}/comprobante`)
    ).body;
    expect(await disponible('Matraz')).toBe(antes - 4);

    await db.query(
      `UPDATE solicitudes_prestamo SET fecha_entrega_programada = now() - interval '16 minutes',
         fecha_limite_tolerancia = now() - interval '1 minute' WHERE id_solicitud = $1`,
      [id],
    );
    // Dos revisiones a la vez no deben liberar el material dos veces.
    await Promise.all([
      como(ingeniero).get('alumno/papeletas'),
      como(ingeniero).get('alumno/papeletas'),
    ]);

    const cancelada = (await como(ingeniero).get(`alumno/papeletas/${id}`)).body
      .papeleta;
    expect(cancelada.estado).toBe('CANCELADA_TOLERANCIA');
    expect(cancelada.fechaCancelacion).toBeTruthy();
    expect(cancelada.token).toEqual({ jti: token.jti, estado: 'REVOKED' });
    expect(await disponible('Matraz')).toBe(antes);
    expect(await disponible('Acetona')).toBe(2000);
    expect(
      (await como(encargado).post('almacen/papeletas/entregar', { token: jwt }))
        .status,
    ).toBe(422);

    const reintento = await como(ingeniero).post(
      'alumno/papeletas',
      papeleta(3, [pedir('Matraz', 1)], entregaValida('16:00')),
    );
    expect(reintento.body.papeleta.estado).toBe('AUTORIZADA');
  });

  it('marca como retraso un préstamo vencido', async () => {
    const inmediata = await como(ingeniero)
      .post(
        'alumno/papeletas',
        papeleta(4, [pedir('Matraz', 1)], entregaValida('16:00')),
      )
      .expect(201);
    const { id } = inmediata.body.papeleta;
    const { jwt } = (
      await como(ingeniero).get(`alumno/papeletas/${id}/comprobante`)
    ).body;
    await como(encargado)
      .post('almacen/papeletas/entregar', { token: jwt })
      .expect(200);
    expect((await como(ingeniero).get('alumno/adeudos')).body.pendientes).toBe(
      0,
    );

    await db.query(
      `UPDATE prestamos SET fecha_entrega = fecha_entrega - interval '5 days',
         fecha_devolucion_prevista = fecha_devolucion_prevista - interval '5 days' WHERE id_solicitud = $1`,
      [id],
    );
    const { adeudos } = (await como(ingeniero).get('alumno/adeudos')).body;
    expect(adeudos[0].tipo).toBe('RETRASO');
  });

  it('rechaza cantidades y artículos inválidos', async () => {
    const enviar = (renglones: object[]) =>
      como(tecnologo).post('alumno/papeletas/validar', papeleta(4, renglones));
    await enviar([pedir('Vaso', 1.5)]).expect(400);
    await enviar([pedir('Vaso', -1)]).expect(400);
    await enviar([pedir('Vaso', 1), pedir('Vaso', 1)]).expect(400);
    await enviar([]).expect(400);
  });

  it('audita cada envío junto con su decisión', async () => {
    expect(
      await contar("auditoria_motpi WHERE origen = 'ENVIO_PAPELETA'"),
    ).toBe(await contar("solicitudes_prestamo WHERE tipo = 'PAPELETA'"));
    expect(
      await contar("auditoria_motpi WHERE btrim(justificacion) = ''"),
    ).toBe(0);
  });
});
