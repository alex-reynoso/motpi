import { MigrationInterface, QueryRunner } from 'typeorm';

/** Devoluciones por partes, adeudos por material no devuelto y responsables. */
export class AgregarEntregaDevolucion1798070000000 implements MigrationInterface {
  name = 'AgregarEntregaDevolucion1798070000000';

  public async up(q: QueryRunner): Promise<void> {
    // Un renglón pasa a tener varios registros: uno por condición y visita.
    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        DROP CONSTRAINT "UQ_devolucion_detalle",
        ADD COLUMN "cantidad" integer,
        ADD COLUMN "id_recibio" uuid,
        ADD CONSTRAINT "FK_devolucion_recibio"
          FOREIGN KEY ("id_recibio") REFERENCES "usuarios"("id_usuario")
    `);
    // El modelo anterior solo guardaba las piezas afectadas; las demás se
    // sobreentendían en buen estado.
    await q.query(`
      INSERT INTO "devoluciones_detalle"
        ("id_detalle", "condicion", "cantidad_afectada", "cantidad", "fecha")
      SELECT v."id_detalle", 'BUENO', 0,
        d."cantidad"::int - v."cantidad_afectada", v."fecha"
      FROM "devoluciones_detalle" v
      JOIN "detalle_papeleta" d ON d."id_detalle" = v."id_detalle"
      WHERE v."condicion" <> 'BUENO' AND d."cantidad"::int > v."cantidad_afectada"
    `);
    await q.query(`
      UPDATE "devoluciones_detalle" v
      SET "cantidad" = CASE WHEN v."condicion" = 'BUENO'
        THEN d."cantidad"::int ELSE v."cantidad_afectada" END
      FROM "detalle_papeleta" d
      WHERE d."id_detalle" = v."id_detalle" AND v."cantidad" IS NULL
    `);
    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        DROP COLUMN "cantidad_afectada",
        ALTER COLUMN "cantidad" SET NOT NULL,
        ADD CONSTRAINT "CHK_devolucion_cantidad" CHECK ("cantidad" > 0)
    `);
    await q.query(`
      CREATE INDEX "IDX_devolucion_detalle"
      ON "devoluciones_detalle" ("id_detalle")
    `);

    await q.query(`
      ALTER TABLE "adeudos"
        DROP CONSTRAINT "CHK_adeudo_tipo",
        ADD CONSTRAINT "CHK_adeudo_tipo"
          CHECK ("tipo" IN ('LIMPIEZA', 'DANO', 'PERDIDA', 'NO_DEVUELTO')),
        ADD COLUMN "id_liquido" uuid,
        ADD COLUMN "nota_liquidacion" text,
        ADD CONSTRAINT "FK_adeudo_liquido"
          FOREIGN KEY ("id_liquido") REFERENCES "usuarios"("id_usuario")
    `);
    // La revisión corre cada minuto y en cada consulta: no debe duplicar.
    await q.query(`
      CREATE UNIQUE INDEX "UQ_adeudo_no_devuelto"
      ON "adeudos" ("id_detalle") WHERE "tipo" = 'NO_DEVUELTO'
    `);
  }

  /** El esquema anterior no admite varias condiciones: conserva una por renglón. */
  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "adeudos" WHERE "tipo" = 'NO_DEVUELTO'`);
    await q.query(`DROP INDEX "UQ_adeudo_no_devuelto"`);
    await q.query(`
      ALTER TABLE "adeudos"
        DROP COLUMN "nota_liquidacion", DROP COLUMN "id_liquido",
        DROP CONSTRAINT "CHK_adeudo_tipo",
        ADD CONSTRAINT "CHK_adeudo_tipo"
          CHECK ("tipo" IN ('LIMPIEZA', 'DANO', 'PERDIDA'))
    `);

    await q.query(`
      DELETE FROM "devoluciones_detalle" a USING "devoluciones_detalle" b
      WHERE a."id_detalle" = b."id_detalle" AND a."id_devolucion" <> b."id_devolucion"
        AND ((a."condicion" = 'BUENO')::int, a."id_devolucion")
          > ((b."condicion" = 'BUENO')::int, b."id_devolucion")
    `);
    await q.query(`DROP INDEX "IDX_devolucion_detalle"`);
    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        ADD COLUMN "cantidad_afectada" integer NOT NULL DEFAULT 0
    `);
    await q.query(`
      UPDATE "devoluciones_detalle" SET "cantidad_afectada" = "cantidad"
      WHERE "condicion" <> 'BUENO'
    `);
    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        DROP COLUMN "id_recibio", DROP COLUMN "cantidad",
        ADD CONSTRAINT "UQ_devolucion_detalle" UNIQUE ("id_detalle")
    `);
  }
}
