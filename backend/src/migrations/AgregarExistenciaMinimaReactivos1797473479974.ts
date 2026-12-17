import { MigrationInterface, QueryRunner } from 'typeorm';

export class AgregarExistenciaMinimaReactivos1797473479974
  implements MigrationInterface {
  name = 'AgregarExistenciaMinimaReactivos1797473479974';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "reactivos"
      ADD COLUMN "existenciaMinima" numeric(12,3)
      NOT NULL DEFAULT 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "reactivos"
      DROP COLUMN "existenciaMinima"
    `);
  }
}