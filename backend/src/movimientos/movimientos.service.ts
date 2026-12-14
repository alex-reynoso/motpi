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
      const inicio = new Date(filtros.fechaInicio);
      if (isNaN(inicio.getTime())) {
        throw new BadRequestException('Fecha inicial inválida');
      }
      query.andWhere('movimiento.fechaMovimiento >= :inicio', { inicio });
    }

    if (filtros.fechaFin) {
      const fin = new Date(filtros.fechaFin);
      if (isNaN(fin.getTime())) {
        throw new BadRequestException('Fecha final inválida');
      }
      fin.setDate(fin.getDate() + 1);
      query.andWhere('movimiento.fechaMovimiento < :fin', { fin });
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
