import 'dotenv/config';
import { join } from 'path';
import { DataSource } from 'typeorm';

import { sembrar } from '../src/seeds/seed-alumnos';

const conectar = (database: string) =>
  new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database,
    migrations: [join(__dirname, '../src/migrations/*.ts')],
    migrationsTableName: 'migraciones',
  }).initialize();

const nombreBase = () => {
  const nombre = process.env.DB_DATABASE_TEST || 'motpi_test';
  // Protección: esta base se borra, nunca debe ser la de desarrollo.
  if (!/^[a-z0-9_]+_test$/.test(nombre)) {
    throw new Error('DB_DATABASE_TEST debe terminar en "_test".');
  }
  return nombre;
};

/** Elimina la base de pruebas, para no dejar datos de prueba en el servidor. */
export async function eliminarBaseDePrueba() {
  const servidor = await conectar('postgres');
  await servidor.query(
    `DROP DATABASE IF EXISTS "${nombreBase()}" WITH (FORCE)`,
  );
  await servidor.destroy();
}

/**
 * Crea desde cero la base de pruebas, con migraciones y seed, y apunta el
 * proceso hacia ella. Debe llamarse antes de importar la aplicación.
 */
export async function prepararBaseDePrueba() {
  const nombre = nombreBase();

  await eliminarBaseDePrueba();
  const servidor = await conectar('postgres');
  await servidor.query(`CREATE DATABASE "${nombre}"`);
  await servidor.destroy();

  const pruebas = await conectar(nombre);
  await pruebas.runMigrations();
  await pruebas.transaction(sembrar);
  await pruebas.destroy();

  process.env.DB_DATABASE = nombre;
}
