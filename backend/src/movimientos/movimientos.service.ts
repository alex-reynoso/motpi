import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Movimiento } from './entities/movimiento.entity';

@Injectable()
export class MovimientosService {
  constructor(
    @InjectRepository(Movimiento)
    private readonly repository: Repository<Movimiento>,
  ) {}

  async listar(filtros: {
    fechaInicio?: string;
    fechaFin?: string;
    tipo?: string;
    idReactivo?: string;
    idLote?: string;
  }) {
    const query = this.repository
      .createQueryBuilder('movimiento')
      .leftJoinAndSelect('movimiento.lote', 'lote')
      .leftJoinAndSelect('lote.reactivo', 'reactivo');

    if (filtros.fechaInicio) {
      query.andWhere(
        'movimiento.fechaMovimiento >= CAST(:inicio AS date)',
        { inicio: filtros.fechaInicio },
      );
    }

    if (filtros.fechaFin) {
      query.andWhere(
        "movimiento.fechaMovimiento < (CAST(:fin AS date) + INTERVAL '1 day')",
        { fin: filtros.fechaFin },
      );
    }

    if (filtros.fechaInicio && filtros.fechaFin &&
        filtros.fechaInicio > filtros.fechaFin) {
      throw new BadRequestException('El rango de fechas es inválido');
    }

    if (filtros.tipo) {
      query.andWhere('movimiento.tipo = :tipo', { tipo: filtros.tipo });
    }

    if (filtros.idReactivo) {
      query.andWhere('reactivo.id = :idReactivo', {
        idReactivo: filtros.idReactivo,
      });
    }

    if (filtros.idLote) {
      query.andWhere('lote.id = :idLote', {
        idLote: filtros.idLote,
      });
    }

    return query.orderBy('movimiento.fechaMovimiento', 'DESC').getMany();
  }
}


