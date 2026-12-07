import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Pesaje } from './entities/pesaje.entity';
import { Lote } from '../lotes/entities/lote.entity';
import { Movimiento } from '../movimientos/entities/movimiento.entity';

@Injectable()
export class PesajesService {
  constructor(private readonly dataSource: DataSource) {}

  async crear(datos: any) {
    const pesoNuevo = Number(datos.pesoNuevo);

    if (!datos.idLote || !Number.isFinite(pesoNuevo) || pesoNuevo < 0) {
      throw new BadRequestException('Lote y peso nuevo válido son obligatorios');
    }

    const queryRunner = this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const lote = await queryRunner.manager.findOne(Lote, {
        where: { id: datos.idLote },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lote) {
        throw new NotFoundException('El lote no existe');
      }

      const pesoAnterior = Number(lote.existenciaActual);

      if (pesoNuevo > pesoAnterior) {
        throw new BadRequestException(
          'El nuevo peso no puede superar la existencia actual',
        );
      }

      const cantidadConsumida = pesoAnterior - pesoNuevo;

      lote.existenciaActual = pesoNuevo;
      await queryRunner.manager.save(Lote, lote);

      const pesaje = queryRunner.manager.create(Pesaje, {
        lote,
        pesoAnterior,
        pesoNuevo,
        cantidadConsumida,
      });

      const resultado = await queryRunner.manager.save(Pesaje, pesaje);

      const movimiento = queryRunner.manager.create(Movimiento, {
        lote,
        tipo: 'CONSUMO',
        cantidad: cantidadConsumida,
        existenciaAnterior: pesoAnterior,
        existenciaNueva: pesoNuevo,
        observaciones: 'Consumo registrado mediante pesaje',
      });

      await queryRunner.manager.save(Movimiento, movimiento);

      await queryRunner.commitTransaction();

      return {
        mensaje: 'Pesaje y movimiento registrados correctamente',
        pesaje: resultado,
        movimiento,
        existenciaActual: pesoNuevo,
        cantidadConsumida,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async listar() {
    return this.dataSource.getRepository(Pesaje).find({
      relations: { lote: { reactivo: true } },
      order: { fechaPesaje: 'DESC' },
    });
  }
}
