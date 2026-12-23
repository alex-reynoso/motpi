/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call --
   supertest tipa el cuerpo de las respuestas como any. */
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';

import {
  HORA,
  entrar,
  entregaValida,
  iniciarApp,
  terminarApp,
  revisado,
} from './ayudas';

type Cliente = Awaited<ReturnType<typeof entrar>>;

describe('Rol DOCENTE (e2e con PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  /** Imparte Química General. */
  let docente: Cliente;
  /** Imparte Química Orgánica. */
  let otroDocente: Cliente;
  let tecnologo: Cliente;
  let ingeniero: Cliente;
  let encargado: Cliente;
  let practicas: { id: string; idMateria: number; numero: number }[];
  let idDocente: string;
  let articulos: { id: string; tipo: string; nombre: string }[];

  const pedir = (texto: string, cantidad: number) => {
    const { tipo, id } = articulos.find((a) => a.nombre.includes(texto))!;
    return { tipo, id, cantidad };
  };
  const disponible = async (texto: string) =>
    (await docente.get('docente/catalogo')).body.articulos.find(
      (a: { nombre: string }) => a.nombre.includes(texto),
    ).disponible as number;
  const contar = async (sql: string) =>
    Number((await db.query(`SELECT count(*) AS n FROM ${sql}`))[0].n);
  const propia = (
    renglones: object[],
    fechaEntrega = entregaValida('18:00'),
    practica = 0,
  ) => ({
    idPractica: practicas[practica].id,
    fechaEntrega,
    articulos: renglones,
  });
  /** Práctica nueva con visto bueno, para que cada prueba sea independiente. */
  let siguiente = 50;
  const practicaConVistoBueno = async () =>
    (
      await docente
        .post('docente/practicas', {
          idMateria: practicas[0].idMateria,
          numero: siguiente++,
          nombre: 'Práctica con visto bueno',
          requiereVistoBueno: true,
        })
        .expect(201)
    ).body.practica.id as string;
  const enviarAlumno = async (
    cliente: Cliente,
    idPractica: string,
    renglones: object[],
    hora = '10:00',
  ) =>
    (
      await cliente
        .post('alumno/papeletas', {
          idPractica,
          idDocente,
          fechaEntrega: entregaValida(hora),
          articulos: renglones,
        })
        .expect(201)
    ).body.papeleta;

  beforeAll(async () => {
    app = await iniciarApp();
    db = app.get(DataSource);
    docente = await entrar(app, 'docente1@motpi.test');
    otroDocente = await entrar(app, 'docente2@motpi.test');
    tecnologo = await entrar(app, 'tecnologo@motpi.test');
    ingeniero = await entrar(app, 'ingeniero@motpi.test');
    encargado = await entrar(app, 'encargado@motpi.test');

    practicas = (await docente.get('docente/practicas')).body.practicas;
    articulos = (await docente.get('docente/catalogo')).body.articulos;
    idDocente = (await docente.get('docente/perfil')).body.perfil.id;
  });

  afterAll(() => terminarApp(app));

  it('expone su perfil y grupos, y separa los permisos por rol', async () => {
    const { body } = await docente.get('docente/perfil').expect(200);
    expect(body.perfil).toMatchObject({ rol: 'DOCENTE' });
    expect(body.perfil.materias).toEqual([
      expect.objectContaining({ nombre: 'Química General', alumnos: 2 }),
    ]);
    expect(body.reglas.horario).toBeNull();

    const { grupos } = (await docente.get('docente/grupos').expect(200)).body;
    expect(grupos).toHaveLength(1);
    expect(grupos[0].alumnos).toHaveLength(2);

    await tecnologo.get('docente/perfil').expect(403);
    await encargado.get('docente/revisiones').expect(403);
    await docente.get('alumno/perfil').expect(403);
    await docente.post('almacen/papeletas/entregar', {}).expect(403);
    await docente.post('reactivos', { nombre: 'X' }).expect(403);
    await docente.post('pesajes', {}).expect(403);
  });

  describe('prácticas', () => {
    it('crea, edita y desactiva prácticas de su materia', async () => {
      const { idMateria } = practicas[0];
      const { body } = await docente
        .post('docente/practicas', { idMateria, numero: 10, nombre: ' pH ' })
        .expect(201);
      expect(body.practica).toMatchObject({
        nombre: 'pH',
        requiereVistoBueno: false,
        activa: true,
      });
      const { id } = body.practica;

      await docente
        .post('docente/practicas', { idMateria, numero: 10, nombre: 'Otra' })
        .expect(409);
      await docente.patch(`docente/practicas/${id}`, { numero: 1 }).expect(409);
      const editada = await docente
        .patch(`docente/practicas/${id}`, { nombre: 'pH y pOH', activa: false })
        .expect(200);
      expect(editada.body.practica).toMatchObject({
        numero: 10,
        nombre: 'pH y pOH',
        activa: false,
      });

      // El alumno deja de verla y ya no puede usarse.
      const visibles = (await tecnologo.get('alumno/practicas')).body.practicas;
      expect(visibles.some((p: { id: string }) => p.id === id)).toBe(false);
      await docente
        .post('docente/papeletas', {
          ...propia([pedir('Vaso', 1)]),
          idPractica: id,
        })
        .expect(404);
    });

    it('impide administrar las de una materia ajena', async () => {
      const { id, idMateria } = practicas[0];
      await otroDocente
        .post('docente/practicas', { idMateria, numero: 90, nombre: 'X' })
        .expect(403);
      await otroDocente
        .patch(`docente/practicas/${id}`, { nombre: 'X' })
        .expect(403);
    });
  });

  describe('papeletas propias', () => {
    it('solicita material exclusivo, lo recibe y lo devuelve', async () => {
      const antes = await disponible('sulfúrico');
      const { body } = await docente
        .post(
          'docente/papeletas',
          propia([pedir('sulfúrico', 100), pedir('Balanza', 1)]),
        )
        .expect(201);
      const p = body.papeleta;
      // Sin ventana por carrera: 18:00 sería inválida para un Tecnólogo.
      expect(p.estado).toBe('AUTORIZADA');
      expect(await disponible('sulfúrico')).toBe(antes - 100);

      const { jwt, solicitante } = (
        await docente.get(`docente/papeletas/${p.id}/comprobante`).expect(200)
      ).body;
      expect(solicitante.rol).toBe('DOCENTE');

      // Sin huella registrada no se entrega; al registrarla, sí.
      await encargado
        .post('almacen/papeletas/entregar', { token: jwt })
        .expect(422);
      await db.query(
        'UPDATE usuarios SET biometria_registrada = true WHERE id_usuario = $1',
        [idDocente],
      );
      await encargado
        .post('almacen/papeletas/entregar', { token: jwt })
        .expect(200);
      await encargado
        .post('almacen/papeletas/entregar', { token: jwt })
        .expect(422);

      const detalle = p.articulos.find((a: { nombre: string }) =>
        a.nombre.includes('Balanza'),
      ).id;
      await encargado
        .post(`almacen/papeletas/${p.id}/devolver`, {
          articulos: [revisado(detalle, { sucias: 1 })],
        })
        .expect(200);
      const adeudos = (await docente.get('docente/adeudos')).body;
      expect(adeudos.pendientes).toBe(1);
      expect(adeudos.adeudos[0].tipo).toBe('LIMPIEZA');
    });

    it('repite la práctica en otra fecha, pero no la misma entrega', async () => {
      const cuerpo = (dias: number) =>
        propia([pedir('Vaso', 1)], entregaValida('09:00', dias), 1);
      const envios = await Promise.all([
        docente.post('docente/papeletas', cuerpo(3)),
        docente.post('docente/papeletas', cuerpo(3)),
      ]);
      expect(envios.map((r) => r.body.papeleta?.estado).sort()).toEqual([
        'AUTORIZADA',
        'DENEGADA',
      ]);
      const otra = await docente.post('docente/papeletas', cuerpo(4));
      expect(otra.body.papeleta.estado).toBe('AUTORIZADA');
    });

    it('deniega una práctica ajena y no confía en el docente enviado', async () => {
      const ajena = await otroDocente
        .post('docente/papeletas/validar', {
          ...propia([pedir('Vaso', 1)]),
          idDocente,
        })
        .expect(200);
      expect(ajena.body.decision).toBe('DENEGADO');
      expect(ajena.body.justificacion).toContain('no pertenece');
    });

    it('el alumno sigue sin acceso a material exclusivo', async () => {
      const p = await enviarAlumno(
        ingeniero,
        practicas[2].id,
        [pedir('sulfúrico', 1)],
        '16:00',
      );
      expect(p.estado).toBe('DENEGADA');
      await tecnologo
        .post('alumno/papeletas/validar', propia([pedir('Vaso', 1)]))
        .expect(400); // sin docente
    });
  });

  describe('visto bueno', () => {
    it('retiene la papeleta sin token hasta que el docente aprueba', async () => {
      const antes = await disponible('Matraz');
      const p = await enviarAlumno(tecnologo, await practicaConVistoBueno(), [
        pedir('Matraz', 2),
      ]);
      expect(p.estado).toBe('PENDIENTE');
      expect(p.token).toBeNull();
      expect(await disponible('Matraz')).toBe(antes - 2);
      await tecnologo.get(`alumno/papeletas/${p.id}/comprobante`).expect(400);
      await encargado.post(`almacen/papeletas/${p.id}/preparar`).expect(422);

      const { papeletas } = (await docente.get('docente/revisiones')).body;
      const vista = papeletas.find((x: { id: string }) => x.id === p.id);
      expect(vista.alumno.numeroRegistro).toBe('DEMO-T001');

      // Otro docente no la ve ni la resuelve.
      expect(
        (await otroDocente.get('docente/revisiones')).body.papeletas,
      ).toHaveLength(0);
      await otroDocente.post(`docente/revisiones/${p.id}/aprobar`).expect(404);

      // Doble clic: solo una aprobación emite token.
      const intentos = await Promise.all([
        docente.post(`docente/revisiones/${p.id}/aprobar`),
        docente.post(`docente/revisiones/${p.id}/aprobar`),
      ]);
      expect(intentos.filter((r) => r.status === 200)).toHaveLength(1);
      expect(intentos.every((r) => r.status < 500)).toBe(true);
      expect(
        await contar(`tokens_autorizacion WHERE id_solicitud = '${p.id}'`),
      ).toBe(1);

      const { jwt } = (
        await tecnologo.get(`alumno/papeletas/${p.id}/comprobante`).expect(200)
      ).body;
      await encargado
        .post('almacen/papeletas/entregar', { token: jwt })
        .expect(200);

      // El docente ve el préstamo, pero nunca el jti de su alumno.
      const texto = JSON.stringify(
        (await docente.get('docente/revisiones')).body,
      );
      expect(texto).not.toContain('jti');
      const { grupos } = (await docente.get('docente/grupos')).body;
      const alumno = grupos[0].alumnos.find(
        (a: { numeroRegistro: string }) => a.numeroRegistro === 'DEMO-T001',
      );
      expect(alumno).toMatchObject({
        prestamosVigentes: 1,
        prestamosVencidos: 0,
      });
    });

    it('al rechazar libera el material, da el motivo y permite reenviar', async () => {
      const antes = await disponible('Acetona');
      const practica = await practicaConVistoBueno();
      const p = await enviarAlumno(tecnologo, practica, [pedir('Acetona', 80)]);
      expect(await disponible('Acetona')).toBe(antes - 80);

      await docente
        .post(`docente/revisiones/${p.id}/rechazar`, { motivo: '  ' })
        .expect(400);
      await docente
        .post(`docente/revisiones/${p.id}/rechazar`, {
          motivo: 'Usa 20 mL, no 80.',
        })
        .expect(200);
      expect(await disponible('Acetona')).toBe(antes);
      await docente.post(`docente/revisiones/${p.id}/aprobar`).expect(422);

      const vista = (await tecnologo.get(`alumno/papeletas/${p.id}`)).body
        .papeleta;
      expect(vista).toMatchObject({
        estado: 'DENEGADA',
        comentarioRevision: 'Usa 20 mL, no 80.',
      });
      const nueva = await enviarAlumno(tecnologo, practica, [
        pedir('Acetona', 20),
      ]);
      expect(nueva.estado).toBe('PENDIENTE');
    });

    it('vence sin visto bueno y libera el material', async () => {
      const antes = await disponible('Probeta');
      const p = await enviarAlumno(
        ingeniero,
        await practicaConVistoBueno(),
        [pedir('Probeta', 1)],
        '16:00',
      );
      await db.query(
        `UPDATE solicitudes_prestamo SET fecha_limite_tolerancia = $2,
           fecha_entrega_programada = $2 WHERE id_solicitud = $1`,
        [p.id, new Date(Date.now() - HORA)],
      );
      await docente.post(`docente/revisiones/${p.id}/aprobar`).expect(422);

      const vista = (await ingeniero.get(`alumno/papeletas/${p.id}`)).body
        .papeleta;
      expect(vista.estado).toBe('CANCELADA_TOLERANCIA');
      expect(vista.motivoCancelacion).toContain('visto bueno');
      expect(await disponible('Probeta')).toBe(antes);
    });

    it('sin la opción activada, la papeleta se autoriza directamente', async () => {
      const p = await enviarAlumno(tecnologo, practicas[2].id, [
        pedir('Vaso', 1),
      ]);
      expect(p.estado).toBe('AUTORIZADA');
      await docente.post(`docente/revisiones/${p.id}/aprobar`).expect(422);
    });
  });

  it('audita cada revisión, también las denegadas', async () => {
    expect(
      await contar(
        "auditoria_motpi WHERE origen = 'REVISION_DOCENTE' AND decision = 'PERMITIDO'",
      ),
    ).toBeGreaterThanOrEqual(2);
    expect(
      await contar(
        "auditoria_motpi WHERE origen = 'REVISION_DOCENTE' AND decision = 'DENEGADO'",
      ),
    ).toBeGreaterThanOrEqual(3);
  });
});
