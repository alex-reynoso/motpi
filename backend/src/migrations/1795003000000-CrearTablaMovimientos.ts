import { MigrationInterface, QueryRunner } from 'typeorm';

export class CrearTablaMovimientos1795003000000 implements MigrationInterface {
  name = 'CrearTablaMovimientos1795003000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "movimientos" (
        "id_movimiento" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tipo" character varying(30) NOT NULL,
        "cantidad" numeric(12,3) NOT NULL,
        "existenciaAnterior" numeric(12,3) NOT NULL,
        "existenciaNueva" numeric(12,3) NOT NULL,
        "observaciones" text,
        "fecha_movimiento" TIMESTAMP NOT NULL DEFAULT now(),
        "id_lote" uuid NOT NULL,
        CONSTRAINT "PK_movimientos" PRIMARY KEY ("id_movimiento"),
        CONSTRAINT "FK_movimientos_lotes"
          FOREIGN KEY ("id_lote")
          REFERENCES "lotes"("id_lote")
          ON DELETE RESTRICT
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "movimientos"`);
  }
}
