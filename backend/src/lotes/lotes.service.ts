import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { fechaLocal } from '../common/fechas';
import { Lote } from './entities/lote.entity';
import { MetodoAsignacion, ordenarLotes } from './orden-lotes';
import { Reactivo } from '../reactivos/entities/reactivo.entity';
import { Movimiento } from '../movimientos/entities/movimiento.entity';

@Injectable()
export class LotesService {
  constructor(private readonly dataSource: DataSource) {}

  async crear(datos: any) {
    const cantidad = Number(datos.cantidadInicial);

    if (
      !datos.idReactivo ||
      !datos.codigo ||
      !Number.isFinite(cantidad) ||
      cantidad <= 0
    ) {
      throw new BadRequestException(
        'Reactivo, código y cantidad inicial válida son obligatorios',
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const reactivo = await queryRunner.manager.findOne(Reactivo, {
        where: { id: datos.idReactivo },
      });

      if (!reactivo) {
        throw new NotFoundException('El reactivo no existe');
      }

      const existente = await queryRunner.manager.findOne(Lote, {
        where: { codigo: datos.codigo },
      });

      if (existente) {
        throw new ConflictException('El código del lote ya está registrado');
      }

      const lote = queryRunner.manager.create(Lote, {
        codigo: datos.codigo,
        cantidadInicial: cantidad,
        existenciaActual: cantidad,
        fechaEntrada: datos.fechaEntrada,
        fechaCaducidad: datos.fechaCaducidad || null,
        reactivo,
      });

      const loteGuardado = await queryRunner.manager.save(Lote, lote);

      const movimiento = queryRunner.manager.create(Movimiento, {
        lote: loteGuardado,
        tipo: 'ENTRADA',
        cantidad,
        existenciaAnterior: 0,
        existenciaNueva: cantidad,
        observaciones: 'Entrada inicial de lote al almacén',
      });

      await queryRunner.manager.save(Movimiento, movimiento);

      await queryRunner.commitTransaction();

      return {
        mensaje: 'Lote y movimiento de entrada registrados correctamente',
        lote: loteGuardado,
        movimiento,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async listar() {
    return this.dataSource.getRepository(Lote).find({
      relations: { reactivo: true },
      order: { fechaEntrada: 'DESC' },
    });
  }

  async recomendar(idReactivo: string, metodo: string) {
    metodo = metodo?.toUpperCase();

    if (!['FIFO', 'FEFO'].includes(metodo)) {
      throw new BadRequestException(
        'El método debe ser FIFO o FEFO',
      );
    }

    const lotes = await this.dataSource.getRepository(Lote).find({
      where: {
        reactivo: { id: idReactivo },
      },
    });

    const disponibles = ordenarLotes(
      lotes,
      metodo as MetodoAsignacion,
      fechaLocal(new Date()),
    );

    return {
      metodo,
      loteRecomendado: disponibles[0] || null,
      lotesDisponibles: disponibles,
      mensaje: disponibles.length
        ? 'Lotes recomendados correctamente'
        : 'No existen lotes disponibles para este reactivo',
    };
  }
}

