import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Plazo guardado por material, responsable de la entrega, estados por pieza y
 * referencia de cada devolución al `jti` con el que se entregó.
 */
export class CompletarEntregaDevolucion1798075000000 implements MigrationInterface {
  name = 'CompletarEntregaDevolucion1798075000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "detalle_papeleta"
        ADD COLUMN "fecha_limite_devolucion" timestamptz,
        ADD CONSTRAINT "CHK_detalle_horas"
          CHECK ("horas_prestamo" BETWEEN 1 AND 72)
    `);
    // La papeleta sigue inmutable. Lo único que se admite es fijar una vez el
    // plazo, porque no se conoce hasta el momento de la entrega.
    await q.query(`
      CREATE OR REPLACE FUNCTION "proteger_detalle_papeleta"() RETURNS trigger AS $$
      BEGIN
        IF TG_OP = 'INSERT' AND EXISTS (
          SELECT 1 FROM "solicitudes_prestamo"
          WHERE "id_solicitud" = NEW."id_solicitud" AND "fecha_solicitud" = now()
        ) THEN
          RETURN NEW;
        END IF;
        IF TG_OP = 'UPDATE' THEN
          IF OLD."fecha_limite_devolucion" IS NULL
            AND to_jsonb(NEW) - 'fecha_limite_devolucion'
              = to_jsonb(OLD) - 'fecha_limite_devolucion'
          THEN
            RETURN NEW;
          END IF;
        END IF;
        RAISE EXCEPTION 'La papeleta enviada es inmutable: no admite cambios de materiales';
      END;
      $$ LANGUAGE plpgsql
    `);
    await q.query(`
      UPDATE "detalle_papeleta" d
      SET "fecha_limite_devolucion" =
        s."fecha_entrega_real" + d."horas_prestamo" * interval '1 hour'
      FROM "solicitudes_prestamo" s
      WHERE s."id_solicitud" = d."id_solicitud" AND NOT d."consumible"
        AND s."fecha_entrega_real" IS NOT NULL AND d."horas_prestamo" IS NOT NULL
    `);

    await q.query(
      `ALTER TABLE "solicitudes_prestamo" ADD COLUMN "id_entrego" uuid`,
    );
    // La auditoría ya registraba quién hizo cada entrega.
    await q.query(`
      UPDATE "solicitudes_prestamo" s
      SET "id_entrego" = a."id_usuario"
      FROM "auditoria_motpi" a
      WHERE a."id_solicitud" = s."id_solicitud"
        AND a."origen" = 'ENTREGA_PAPELETA' AND a."decision" = 'PERMITIDO'
        AND s."fecha_entrega_real" IS NOT NULL
    `);
    await q.query(`
      ALTER TABLE "solicitudes_prestamo" ADD CONSTRAINT "FK_solicitud_entrego"
        FOREIGN KEY ("id_entrego") REFERENCES "usuarios"("id_usuario")
    `);

    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        DROP CONSTRAINT "CHK_devolucion_condicion",
        ADD COLUMN "jti" uuid
    `);
    await q.query(`
      UPDATE "devoluciones_detalle" v
      SET "jti" = t."jti",
        "condicion" = CASE v."condicion"
          WHEN 'BUENO' THEN 'DEVUELTO_OK'
          WHEN 'SUCIO' THEN 'SIN_LIMPIAR'
          WHEN 'DANADO' THEN 'CON_DAÑO'
          ELSE v."condicion" END
      FROM "detalle_papeleta" d
      LEFT JOIN "tokens_autorizacion" t
        ON t."id_solicitud" = d."id_solicitud" AND t."estado" = 'CONSUMED'
      WHERE d."id_detalle" = v."id_detalle"
    `);
    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        ADD CONSTRAINT "CHK_devolucion_condicion" CHECK ("condicion" IN
          ('DEVUELTO_OK', 'SIN_LIMPIAR', 'CON_DAÑO', 'PERDIDO')),
        ADD CONSTRAINT "FK_devolucion_token"
          FOREIGN KEY ("jti") REFERENCES "tokens_autorizacion"("jti")
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        DROP CONSTRAINT "CHK_devolucion_condicion", DROP COLUMN "jti"
    `);
    await q.query(`
      UPDATE "devoluciones_detalle" SET "condicion" = CASE "condicion"
        WHEN 'DEVUELTO_OK' THEN 'BUENO'
        WHEN 'SIN_LIMPIAR' THEN 'SUCIO'
        WHEN 'CON_DAÑO' THEN 'DANADO'
        ELSE "condicion" END
    `);
    await q.query(`
      ALTER TABLE "devoluciones_detalle"
        ADD CONSTRAINT "CHK_devolucion_condicion"
          CHECK ("condicion" IN ('BUENO', 'SUCIO', 'DANADO', 'PERDIDO'))
    `);
    await q.query(
      `ALTER TABLE "solicitudes_prestamo" DROP COLUMN "id_entrego"`,
    );
    await q.query(`
      CREATE OR REPLACE FUNCTION "proteger_detalle_papeleta"() RETURNS trigger AS $$
      BEGIN
        IF TG_OP = 'INSERT' AND EXISTS (
          SELECT 1 FROM "solicitudes_prestamo"
          WHERE "id_solicitud" = NEW."id_solicitud" AND "fecha_solicitud" = now()
        ) THEN
          RETURN NEW;
        END IF;
        RAISE EXCEPTION 'La papeleta enviada es inmutable: no admite cambios de materiales';
      END;
      $$ LANGUAGE plpgsql
    `);
    await q.query(`
      ALTER TABLE "detalle_papeleta"
        DROP CONSTRAINT "CHK_detalle_horas",
        DROP COLUMN "fecha_limite_devolucion"
    `);
  }
}
