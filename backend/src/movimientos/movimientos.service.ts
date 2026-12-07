import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Movimiento } from './entities/movimiento.entity';

@Injectable()
export class MovimientosService {
  constructor(
    @InjectRepository(Movimiento)
    private readonly repository: Repository<Movimiento>,
  ) {}

  async listar() {
    return this.repository.find({
      relations: { lote: { reactivo: true } },
      order: { fechaMovimiento: 'DESC' },
    });
  }
}
