import { MigrationInterface, QueryRunner } from 'typeorm';

/** Papeletas propias del docente y visto bueno por práctica. */
export class AgregarRolDocente1797990000000 implements MigrationInterface {
  name = 'AgregarRolDocente1797990000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "practicas"
        ADD COLUMN "requiere_visto_bueno" boolean NOT NULL DEFAULT false
    `);
    await q.query(`
      ALTER TABLE "solicitudes_prestamo"
        ADD COLUMN "rol_solicitante" varchar(20) NOT NULL DEFAULT 'ALUMNO',
        ADD COLUMN "fecha_revision" timestamptz,
        ADD COLUMN "comentario_revision" text,
        ADD CONSTRAINT "CHK_solicitud_rol_solicitante"
          CHECK ("rol_solicitante" IN ('ALUMNO', 'DOCENTE'))
    `);

    // Un docente repite la misma práctica con varios grupos: la unicidad por
    // práctica es solo de alumnos y la suya incluye la fecha de entrega.
    await q.query(`DROP INDEX "UQ_papeleta_vigente_por_practica"`);
    await q.query(`
      CREATE UNIQUE INDEX "UQ_papeleta_alumno_por_practica"
      ON "solicitudes_prestamo" ("id_usuario", "id_practica")
      WHERE "tipo" = 'PAPELETA' AND "rol_solicitante" = 'ALUMNO'
        AND "estado" NOT IN ('DENEGADA', 'CANCELADA', 'CANCELADA_TOLERANCIA')
    `);
    await q.query(`
      CREATE UNIQUE INDEX "UQ_papeleta_docente_por_entrega"
      ON "solicitudes_prestamo" ("id_usuario", "id_practica", "fecha_entrega_programada")
      WHERE "tipo" = 'PAPELETA' AND "rol_solicitante" = 'DOCENTE'
        AND "estado" NOT IN ('DENEGADA', 'CANCELADA', 'CANCELADA_TOLERANCIA')
    `);

    // Una papeleta sin visto bueno también aparta material y debe caducar.
    await q.query(`DROP INDEX "IDX_papeleta_tolerancia"`);
    await q.query(`
      CREATE INDEX "IDX_papeleta_por_recoger"
      ON "solicitudes_prestamo" ("fecha_limite_tolerancia")
      WHERE "tipo" = 'PAPELETA'
        AND "estado" IN ('PENDIENTE', 'AUTORIZADA', 'EN_PREPARACION')
    `);
    await q.query(`
      CREATE INDEX "IDX_papeleta_docente"
      ON "solicitudes_prestamo" ("id_docente", "estado")
    `);
  }

  /** Falla si un docente ya repitió una práctica: el índice anterior no lo admite. */
  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "IDX_papeleta_docente"`);
    await q.query(`DROP INDEX "IDX_papeleta_por_recoger"`);
    await q.query(`DROP INDEX "UQ_papeleta_docente_por_entrega"`);
    await q.query(`DROP INDEX "UQ_papeleta_alumno_por_practica"`);
    await q.query(`
      CREATE UNIQUE INDEX "UQ_papeleta_vigente_por_practica"
      ON "solicitudes_prestamo" ("id_usuario", "id_practica")
      WHERE "tipo" = 'PAPELETA'
        AND "estado" NOT IN ('DENEGADA', 'CANCELADA', 'CANCELADA_TOLERANCIA')
    `);
    await q.query(`
      CREATE INDEX "IDX_papeleta_tolerancia"
      ON "solicitudes_prestamo" ("fecha_limite_tolerancia")
      WHERE "tipo" = 'PAPELETA' AND "estado" IN ('AUTORIZADA', 'EN_PREPARACION')
    `);
    await q.query(`
      ALTER TABLE "solicitudes_prestamo"
        DROP CONSTRAINT "CHK_solicitud_rol_solicitante",
        DROP COLUMN "comentario_revision", DROP COLUMN "fecha_revision",
        DROP COLUMN "rol_solicitante"
    `);
    await q.query(`ALTER TABLE "practicas" DROP COLUMN "requiere_visto_bueno"`);
  }
}
