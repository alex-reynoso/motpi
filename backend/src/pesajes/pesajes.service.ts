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

  async crear(datos: { idLote: string; pesoNuevo: number }) {
    const pesoNuevo = Number(datos.pesoNuevo);

    if (
      !datos.idLote ||
      !Number.isFinite(pesoNuevo) ||
      pesoNuevo < 0 ||
      !Number.isInteger(pesoNuevo * 1000)
    ) {
      throw new BadRequestException(
        'Lote y peso válido con máximo tres decimales son obligatorios',
      );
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

      const hoy = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Mexico_City',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());

      if (lote.fechaCaducidad && lote.fechaCaducidad < hoy) {
        throw new BadRequestException(
          'No se puede registrar consumo de un lote caducado',
        );
      }

      const pesoAnterior = Number(lote.existenciaActual);

      if (pesoNuevo > pesoAnterior) {
        throw new BadRequestException(
          'El nuevo peso no puede superar la existencia actual',
        );
      }

      if (pesoNuevo === pesoAnterior) {
        await queryRunner.rollbackTransaction();

        return {
          actualizado: false,
          mensaje: 'El peso no cambió. No se registraron modificaciones.',
          existenciaActual: pesoAnterior,
          cantidadConsumida: 0,
        };
      }

      const cantidadConsumida = Number(
        (pesoAnterior - pesoNuevo).toFixed(3),
      );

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
        actualizado: true,
        mensaje: 'Pesaje y movimiento registrados correctamente',
        pesaje: resultado,
        movimiento,
        existenciaActual: pesoNuevo,
        cantidadConsumida,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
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
