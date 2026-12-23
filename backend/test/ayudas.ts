import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { PASSWORD_DEMO } from '../src/seeds/seed-alumnos';
import { eliminarBaseDePrueba, prepararBaseDePrueba } from './base-de-prueba';

export const HORA = 3_600_000;

/** Fecha a la hora indicada (UTC-6), con más de 24 h de margen. */
export function entregaValida(hora: string, dias = 2): string {
  const dia = new Date(Date.now() + dias * 24 * HORA - 6 * HORA)
    .toISOString()
    .slice(0, 10);
  return new Date(`${dia}T${hora}:00-06:00`).toISOString();
}

export async function iniciarApp(): Promise<INestApplication<App>> {
  await prepararBaseDePrueba();
  // Importación diferida: la configuración se lee al cargar el módulo.
  const { AppModule } = await import('../src/app.module.js');
  const modulo = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app: INestApplication<App> = modulo.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  return app.init();
}

export async function terminarApp(app?: INestApplication<App>) {
  await app?.close();
  await eliminarBaseDePrueba();
}

/** Inicia sesión y devuelve un cliente HTTP con esa identidad. */
export async function entrar(app: INestApplication<App>, correo: string) {
  const respuesta = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ correo, password: PASSWORD_DEMO })
    .expect(201);
  const token = (respuesta.body as { access_token: string }).access_token;
  const pedir = (metodo: 'get' | 'post' | 'patch', ruta: string) =>
    request(app.getHttpServer())
      [metodo](`/api/v1/${ruta}`)
      .auth(token, { type: 'bearer' });

  return {
    token,
    get: (ruta: string) => pedir('get', ruta),
    post: (ruta: string, cuerpo: object = {}) =>
      pedir('post', ruta).send(cuerpo),
    patch: (ruta: string, cuerpo: object) => pedir('patch', ruta).send(cuerpo),
  };
}

/** Renglón de una devolución; lo que no se indica vale cero. */
export const revisado = (idDetalle: string, piezas: object) => ({
  idDetalle,
  buenas: 0,
  sucias: 0,
  danadas: 0,
  perdidas: 0,
  ...piezas,
});
