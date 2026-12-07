import { MigrationInterface, QueryRunner } from 'typeorm';

export class CrearTablaLotes1795001000000 implements MigrationInterface {
  name = 'CrearTablaLotes1795001000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "lotes" (
        "id_lote" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "codigo" character varying(80) NOT NULL,
        "cantidadInicial" numeric(12,3) NOT NULL,
        "existenciaActual" numeric(12,3) NOT NULL,
        "fechaEntrada" date NOT NULL,
        "fechaCaducidad" date,
        "fecha_registro" TIMESTAMP NOT NULL DEFAULT now(),
        "id_reactivo" uuid NOT NULL,
        CONSTRAINT "UQ_lotes_codigo" UNIQUE ("codigo"),
        CONSTRAINT "PK_lotes" PRIMARY KEY ("id_lote"),
        CONSTRAINT "FK_lotes_reactivos"
          FOREIGN KEY ("id_reactivo")
          REFERENCES "reactivos"("id_reactivo")
          ON DELETE RESTRICT
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "lotes"`);
  }
}
