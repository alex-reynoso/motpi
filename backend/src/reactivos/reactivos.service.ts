import { Injectable, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Reactivo } from './entities/reactivo.entity';

@Injectable()
export class ReactivosService {
  constructor(
    @InjectRepository(Reactivo)
    private readonly repository: Repository<Reactivo>,
    private readonly dataSource: DataSource,
  ) {}

  async crear(datos: Partial<Reactivo>) {
    if (datos.numeroCas) {
      const existente = await this.repository.findOne({
        where: { numeroCas: datos.numeroCas },
      });

      if (existente) {
        throw new ConflictException('Este reactivo ya se encuentra registrado. Para agregar más existencia, registra un nuevo lote.');
      }
    }

    const reactivo = this.repository.create(datos);
    return this.repository.save(reactivo);
  }

  async listar() {
    const resultados = await this.dataSource.query(`
      SELECT
        r."id_reactivo" AS "id",
        r."nombre" AS "nombre",
        r."numeroCas" AS "numeroCas",
        r."formulaQuimica" AS "formulaQuimica",
        r."descripcion" AS "descripcion",
        r."unidadMedida" AS "unidadMedida",
        r."activo" AS "activo",
        r."fecha_registro" AS "fechaRegistro",
        r."existenciaMinima" AS "existenciaMinima",
        COALESCE(SUM(l."existenciaActual"), 0) AS "existenciaTotal"
      FROM "reactivos" r
      LEFT JOIN "lotes" l
        ON l."id_reactivo" = r."id_reactivo"
      GROUP BY r."id_reactivo"
      ORDER BY r."nombre" ASC
    `);

    return resultados.map((reactivo) => {
      const existenciaTotal = Number(reactivo.existenciaTotal);
      const existenciaMinima = Number(reactivo.existenciaMinima);

      return {
        ...reactivo,
        existenciaTotal,
        existenciaMinima,
        estado:
          existenciaTotal <= existenciaMinima ? 'BAJO' : 'NORMAL',
      };
    });
  }
}
