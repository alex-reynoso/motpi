import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Soporte de base de datos para el rol Alumno: perfil académico, seguridad
 * química, materiales por cantidad, papeletas, adeudos y auditoría.
 *
 * Es aditiva: solo agrega columnas opcionales o con valor por defecto, de modo
 * que los datos y endpoints previos siguen funcionando igual.
 */
export class CrearModuloAlumnos1797981000000 implements MigrationInterface {
  name = 'CrearModuloAlumnos1797981000000';

  public async up(q: QueryRunner): Promise<void> {
    // 1. Perfil del alumno. El número de registro es la columna "matricula".
    await q.query(`
      ALTER TABLE "usuarios"
        ADD COLUMN "nivel_carrera" varchar(20),
        ADD COLUMN "carrera" varchar(120),
        ADD COLUMN "biometria_registrada" boolean NOT NULL DEFAULT false,
        ADD CONSTRAINT "CHK_nivel_carrera" CHECK (
          "nivel_carrera" IS NULL OR "nivel_carrera" IN ('TECNOLOGO', 'INGENIERO')
        )
    `);

    // El docente depende del grupo cursado, por eso vive en la inscripción.
    await q.query(`
      ALTER TABLE "inscripciones"
        ADD COLUMN "id_docente" uuid,
        ADD CONSTRAINT "FK_inscripcion_docente"
          FOREIGN KEY ("id_docente") REFERENCES "usuarios"("id_usuario")
    `);

    await q.query(`
      CREATE TABLE "practicas" (
        "id_practica" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "id_materia" integer NOT NULL,
        "numero" integer NOT NULL,
        "nombre" varchar(150) NOT NULL,
        "descripcion" text,
        "activa" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_practicas" PRIMARY KEY ("id_practica"),
        CONSTRAINT "UQ_practica_materia_numero" UNIQUE ("id_materia", "numero"),
        CONSTRAINT "FK_practica_materia"
          FOREIGN KEY ("id_materia") REFERENCES "materias"("id_materia")
      )
    `);

    // 2. Seguridad química y reglas de solicitud de reactivos.
    // El código QR tiene valor por defecto para cubrir también los reactivos
    // existentes y los que se creen con el endpoint previo.
    await q.query(`
      ALTER TABLE "reactivos"
        ADD COLUMN "clasificacionPeligrosidad" varchar(200),
        ADD COLUMN "palabraAdvertencia" varchar(20),
        ADD COLUMN "pictogramasGhs" text[] NOT NULL DEFAULT '{}',
        ADD COLUMN "frasesH" text[] NOT NULL DEFAULT '{}',
        ADD COLUMN "medidasSeguridad" text,
        ADD COLUMN "soloDocente" boolean NOT NULL DEFAULT false,
        ADD COLUMN "entregaInmediata" boolean NOT NULL DEFAULT false,
        ADD COLUMN "metodoAsignacion" varchar(4) NOT NULL DEFAULT 'FEFO',
        ADD COLUMN "codigoQr" varchar(40) NOT NULL DEFAULT
          concat('REA-', upper(substr(encode(uuid_send(uuid_generate_v4()), 'hex'), 1, 12))),
        ADD CONSTRAINT "UQ_reactivos_codigo_qr" UNIQUE ("codigoQr"),
        ADD CONSTRAINT "CHK_reactivos_metodo"
          CHECK ("metodoAsignacion" IN ('FIFO', 'FEFO')),
        ADD CONSTRAINT "CHK_reactivos_ghs" CHECK (
          "pictogramasGhs" <@ ARRAY['GHS01','GHS02','GHS03','GHS04','GHS05',
                                    'GHS06','GHS07','GHS08','GHS09']::text[]
        )
    `);

    // 3. Materiales controlados por cantidad (vidriería, consumibles).
    // "recursos" se conserva para equipo único con número de serie.
    await q.query(`
      CREATE TABLE "materiales" (
        "id_material" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "nombre" varchar(150) NOT NULL,
        "categoria" varchar(60) NOT NULL,
        "descripcion" text,
        "consumible" boolean NOT NULL DEFAULT false,
        "existencia_total" integer NOT NULL DEFAULT 0,
        "existencia_disponible" integer NOT NULL DEFAULT 0,
        "existencia_minima" integer NOT NULL DEFAULT 0,
        "solo_docente" boolean NOT NULL DEFAULT false,
        "entrega_inmediata" boolean NOT NULL DEFAULT false,
        "horas_maximas_prestamo" integer NOT NULL DEFAULT 72,
        "codigo_qr" varchar(40) NOT NULL DEFAULT
          concat('MAT-', upper(substr(encode(uuid_send(uuid_generate_v4()), 'hex'), 1, 12))),
        "activo" boolean NOT NULL DEFAULT true,
        "fecha_registro" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_materiales" PRIMARY KEY ("id_material"),
        CONSTRAINT "UQ_materiales_nombre" UNIQUE ("nombre"),
        CONSTRAINT "UQ_materiales_codigo_qr" UNIQUE ("codigo_qr"),
        CONSTRAINT "CHK_materiales_existencia" CHECK (
          "existencia_disponible" >= 0
          AND "existencia_total" >= "existencia_disponible"
        ),
        CONSTRAINT "CHK_materiales_horas"
          CHECK ("horas_maximas_prestamo" BETWEEN 1 AND 72)
      )
    `);

    // 4. La papeleta extiende la solicitud existente: así reutiliza decisión,
    // préstamo y token. tipo = 'EQUIPO' identifica el flujo anterior.
    await q.query(`CREATE SEQUENCE "papeletas_folio_seq"`);
    await q.query(`
      ALTER TABLE "solicitudes_prestamo"
        ADD COLUMN "tipo" varchar(15) NOT NULL DEFAULT 'EQUIPO',
        ADD COLUMN "folio" varchar(20),
        ADD COLUMN "id_practica" uuid,
        ADD COLUMN "id_docente" uuid,
        ADD COLUMN "entrega_inmediata" boolean NOT NULL DEFAULT false,
        ADD COLUMN "fecha_entrega_programada" timestamptz,
        ADD COLUMN "fecha_limite_tolerancia" timestamptz,
        ADD COLUMN "fecha_entrega_real" timestamptz,
        ADD COLUMN "fecha_cancelacion" timestamptz,
        ADD COLUMN "motivo_cancelacion" text,
        ADD CONSTRAINT "UQ_solicitud_folio" UNIQUE ("folio"),
        ADD CONSTRAINT "CHK_solicitud_tipo" CHECK ("tipo" IN ('EQUIPO', 'PAPELETA')),
        ADD CONSTRAINT "CHK_papeleta_completa" CHECK (
          "tipo" = 'EQUIPO' OR (
            "folio" IS NOT NULL AND "id_practica" IS NOT NULL
            AND "id_docente" IS NOT NULL
            AND "fecha_entrega_programada" IS NOT NULL
            AND "fecha_limite_tolerancia" IS NOT NULL
          )
        ),
        ADD CONSTRAINT "FK_solicitud_practica"
          FOREIGN KEY ("id_practica") REFERENCES "practicas"("id_practica"),
        ADD CONSTRAINT "FK_solicitud_docente"
          FOREIGN KEY ("id_docente") REFERENCES "usuarios"("id_usuario")
    `);

    // Respaldo en BD de la regla de no duplicidad, por si dos peticiones
    // simultáneas lograran pasar la evaluación del motor.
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
      CREATE TABLE "detalle_papeleta" (
        "id_detalle" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "id_solicitud" uuid NOT NULL,
        "id_reactivo" uuid,
        "id_material" uuid,
        "cantidad" numeric(12,3) NOT NULL,
        "unidad" varchar(30) NOT NULL,
        "consumible" boolean NOT NULL,
        "horas_prestamo" integer,
        CONSTRAINT "PK_detalle_papeleta" PRIMARY KEY ("id_detalle"),
        CONSTRAINT "UQ_detalle_papeleta_reactivo" UNIQUE ("id_solicitud", "id_reactivo"),
        CONSTRAINT "UQ_detalle_papeleta_material" UNIQUE ("id_solicitud", "id_material"),
        CONSTRAINT "CHK_detalle_un_articulo"
          CHECK (num_nonnulls("id_reactivo", "id_material") = 1),
        CONSTRAINT "CHK_detalle_cantidad" CHECK ("cantidad" > 0),
        CONSTRAINT "FK_detalle_papeleta_solicitud"
          FOREIGN KEY ("id_solicitud") REFERENCES "solicitudes_prestamo"("id_solicitud"),
        CONSTRAINT "FK_detalle_papeleta_reactivo"
          FOREIGN KEY ("id_reactivo") REFERENCES "reactivos"("id_reactivo"),
        CONSTRAINT "FK_detalle_papeleta_material"
          FOREIGN KEY ("id_material") REFERENCES "materiales"("id_material")
      )
    `);

    // Inmutabilidad: los renglones solo se insertan en la misma transacción que
    // crea la papeleta y nunca cambian. "fecha_solicitud" toma now(), que en
    // PostgreSQL es constante durante la transacción y la identifica.
    await q.query(`
      CREATE FUNCTION "proteger_detalle_papeleta"() RETURNS trigger AS $$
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
      CREATE TRIGGER "TRG_detalle_papeleta_inmutable"
      BEFORE INSERT OR UPDATE OR DELETE ON "detalle_papeleta"
      FOR EACH ROW EXECUTE FUNCTION "proteger_detalle_papeleta"()
    `);

    await q.query(`
      CREATE TABLE "asignaciones_lote" (
        "id_asignacion" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "id_detalle" uuid NOT NULL,
        "id_lote" uuid NOT NULL,
        "cantidad" numeric(12,3) NOT NULL,
        "estado" varchar(15) NOT NULL DEFAULT 'RESERVADA',
        CONSTRAINT "PK_asignaciones_lote" PRIMARY KEY ("id_asignacion"),
        CONSTRAINT "CHK_asignacion_estado"
          CHECK ("estado" IN ('RESERVADA', 'ENTREGADA', 'LIBERADA')),
        CONSTRAINT "CHK_asignacion_cantidad" CHECK ("cantidad" > 0),
        CONSTRAINT "FK_asignacion_detalle"
          FOREIGN KEY ("id_detalle") REFERENCES "detalle_papeleta"("id_detalle"),
        CONSTRAINT "FK_asignacion_lote"
          FOREIGN KEY ("id_lote") REFERENCES "lotes"("id_lote")
      )
    `);
    await q.query(`
      CREATE INDEX "IDX_asignacion_reservada"
      ON "asignaciones_lote" ("id_lote") WHERE "estado" = 'RESERVADA'
    `);

    // 5. Entrega, devolución y adeudos.
    // Solo se guarda el resultado de la verificación, nunca la huella.
    await q.query(`
      CREATE TABLE "verificaciones_biometricas" (
        "id_verificacion" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "id_solicitud" uuid NOT NULL,
        "metodo" varchar(30) NOT NULL,
        "verificada" boolean NOT NULL,
        "simulada" boolean NOT NULL,
        "detalle" text,
        "fecha" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_verificaciones_biometricas" PRIMARY KEY ("id_verificacion"),
        CONSTRAINT "FK_verificacion_solicitud"
          FOREIGN KEY ("id_solicitud") REFERENCES "solicitudes_prestamo"("id_solicitud")
      )
    `);
    await q.query(`
      CREATE TABLE "devoluciones_detalle" (
        "id_devolucion" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "id_detalle" uuid NOT NULL,
        "condicion" varchar(15) NOT NULL,
        "cantidad_afectada" integer NOT NULL DEFAULT 0,
        "observaciones" text,
        "fecha" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_devoluciones_detalle" PRIMARY KEY ("id_devolucion"),
        CONSTRAINT "UQ_devolucion_detalle" UNIQUE ("id_detalle"),
        CONSTRAINT "CHK_devolucion_condicion"
          CHECK ("condicion" IN ('BUENO', 'SUCIO', 'DANADO', 'PERDIDO')),
        CONSTRAINT "FK_devolucion_detalle"
          FOREIGN KEY ("id_detalle") REFERENCES "detalle_papeleta"("id_detalle")
      )
    `);
    await q.query(`
      CREATE TABLE "adeudos" (
        "id_adeudo" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "id_usuario" uuid NOT NULL,
        "id_detalle" uuid NOT NULL,
        "tipo" varchar(15) NOT NULL,
        "cantidad" integer NOT NULL,
        "descripcion" text NOT NULL,
        "estado" varchar(15) NOT NULL DEFAULT 'PENDIENTE',
        "fecha_creacion" timestamptz NOT NULL DEFAULT now(),
        "fecha_liquidacion" timestamptz,
        CONSTRAINT "PK_adeudos" PRIMARY KEY ("id_adeudo"),
        CONSTRAINT "CHK_adeudo_tipo" CHECK ("tipo" IN ('LIMPIEZA', 'DANO', 'PERDIDA')),
        CONSTRAINT "CHK_adeudo_estado" CHECK ("estado" IN ('PENDIENTE', 'LIQUIDADO')),
        CONSTRAINT "CHK_adeudo_cantidad" CHECK ("cantidad" > 0),
        CONSTRAINT "FK_adeudo_usuario"
          FOREIGN KEY ("id_usuario") REFERENCES "usuarios"("id_usuario"),
        CONSTRAINT "FK_adeudo_detalle"
          FOREIGN KEY ("id_detalle") REFERENCES "detalle_papeleta"("id_detalle")
      )
    `);

    // 6. Auditoría de TODAS las evaluaciones, incluso las que no llegan a
    // crear una solicitud ("decisiones_motpi" exige una).
    await q.query(`
      CREATE TABLE "auditoria_motpi" (
        "id_auditoria" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "origen" varchar(30) NOT NULL,
        "id_usuario" uuid,
        "id_solicitud" uuid,
        "accion" varchar(40) NOT NULL,
        "sujeto" jsonb NOT NULL,
        "recurso" jsonb NOT NULL,
        "contexto" jsonb NOT NULL,
        "decision" varchar(20) NOT NULL,
        "justificacion" text NOT NULL,
        "reglas" jsonb NOT NULL DEFAULT '[]',
        "fecha" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_auditoria_motpi" PRIMARY KEY ("id_auditoria"),
        CONSTRAINT "CHK_auditoria_decision"
          CHECK ("decision" IN ('PERMITIDO', 'DENEGADO')),
        CONSTRAINT "FK_auditoria_usuario"
          FOREIGN KEY ("id_usuario") REFERENCES "usuarios"("id_usuario"),
        CONSTRAINT "FK_auditoria_solicitud"
          FOREIGN KEY ("id_solicitud") REFERENCES "solicitudes_prestamo"("id_solicitud")
      )
    `);
    await q.query(`
      CREATE INDEX "IDX_auditoria_usuario_fecha"
      ON "auditoria_motpi" ("id_usuario", "fecha")
    `);

    // 7. REVOKED: token de una papeleta cancelada, que nunca se consumió.
    await q.query(`
      ALTER TABLE "tokens_autorizacion"
        DROP CONSTRAINT "CHK_estado_token",
        ADD CONSTRAINT "CHK_estado_token"
          CHECK ("estado" IN ('ISSUED', 'CONSUMED', 'REVOKED'))
    `);
  }

  /**
   * Revierte la estructura. Las papeletas y su historial se eliminan porque el
   * esquema anterior no puede representarlas.
   */
  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "auditoria_motpi"`);
    await q.query(`DROP TABLE "adeudos"`);
    await q.query(`DROP TABLE "devoluciones_detalle"`);
    await q.query(`DROP TABLE "verificaciones_biometricas"`);
    await q.query(`DROP TABLE "asignaciones_lote"`);
    await q.query(`DROP TABLE "detalle_papeleta"`);
    await q.query(`DROP FUNCTION "proteger_detalle_papeleta"()`);

    for (const tabla of [
      'tokens_autorizacion',
      'prestamos',
      'decisiones_motpi',
    ]) {
      await q.query(`
        DELETE FROM "${tabla}" WHERE "id_solicitud" IN (
          SELECT "id_solicitud" FROM "solicitudes_prestamo" WHERE "tipo" = 'PAPELETA'
        )
      `);
    }
    await q.query(
      `DELETE FROM "solicitudes_prestamo" WHERE "tipo" = 'PAPELETA'`,
    );
    await q.query(`
      ALTER TABLE "tokens_autorizacion"
        DROP CONSTRAINT "CHK_estado_token",
        ADD CONSTRAINT "CHK_estado_token" CHECK ("estado" IN ('ISSUED', 'CONSUMED'))
    `);

    await q.query(`DROP INDEX "IDX_papeleta_tolerancia"`);
    await q.query(`DROP INDEX "UQ_papeleta_vigente_por_practica"`);
    await q.query(`
      ALTER TABLE "solicitudes_prestamo"
        DROP CONSTRAINT "CHK_papeleta_completa",
        DROP COLUMN "tipo", DROP COLUMN "folio", DROP COLUMN "id_practica",
        DROP COLUMN "id_docente", DROP COLUMN "entrega_inmediata",
        DROP COLUMN "fecha_entrega_programada", DROP COLUMN "fecha_limite_tolerancia",
        DROP COLUMN "fecha_entrega_real", DROP COLUMN "fecha_cancelacion",
        DROP COLUMN "motivo_cancelacion"
    `);
    await q.query(`DROP SEQUENCE "papeletas_folio_seq"`);
    await q.query(`DROP TABLE "materiales"`);
    await q.query(`
      ALTER TABLE "reactivos"
        DROP COLUMN "clasificacionPeligrosidad", DROP COLUMN "palabraAdvertencia",
        DROP COLUMN "pictogramasGhs", DROP COLUMN "frasesH",
        DROP COLUMN "medidasSeguridad", DROP COLUMN "soloDocente",
        DROP COLUMN "entregaInmediata", DROP COLUMN "metodoAsignacion",
        DROP COLUMN "codigoQr"
    `);
    await q.query(`DROP TABLE "practicas"`);
    await q.query(`ALTER TABLE "inscripciones" DROP COLUMN "id_docente"`);
    await q.query(`
      ALTER TABLE "usuarios"
        DROP COLUMN "nivel_carrera", DROP COLUMN "carrera",
        DROP COLUMN "biometria_registrada"
    `);
  }
}
