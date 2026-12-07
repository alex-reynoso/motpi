import { MigrationInterface, QueryRunner } from 'typeorm';

export class CrearTablaReactivos1795000000000
  implements MigrationInterface {

  name = 'CrearTablaReactivos1795000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "reactivos" (
        "id_reactivo" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "nombre" character varying(150) NOT NULL,
        "numeroCas" character varying(30),
        "formulaQuimica" character varying(100),
        "descripcion" text,
        "unidadMedida" character varying(30) NOT NULL DEFAULT 'GRAMOS',
        "activo" boolean NOT NULL DEFAULT true,
        "fecha_registro" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_reactivos_numero_cas" UNIQUE ("numeroCas"),
        CONSTRAINT "PK_reactivos" PRIMARY KEY ("id_reactivo")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "reactivos"`);
  }
}
