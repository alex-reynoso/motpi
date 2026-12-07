import { MigrationInterface, QueryRunner } from 'typeorm';

export class CrearTablaPesajes1795002000000 implements MigrationInterface {
  name = 'CrearTablaPesajes1795002000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "pesajes" (
        "id_pesaje" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "pesoAnterior" numeric(12,3) NOT NULL,
        "pesoNuevo" numeric(12,3) NOT NULL,
        "cantidadConsumida" numeric(12,3) NOT NULL,
        "fecha_pesaje" TIMESTAMP NOT NULL DEFAULT now(),
        "id_lote" uuid NOT NULL,
        CONSTRAINT "PK_pesajes" PRIMARY KEY ("id_pesaje"),
        CONSTRAINT "FK_pesajes_lotes"
          FOREIGN KEY ("id_lote")
          REFERENCES "lotes"("id_lote")
          ON DELETE RESTRICT
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "pesajes"`);
  }
}
