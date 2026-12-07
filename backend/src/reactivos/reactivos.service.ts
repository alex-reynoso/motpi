import { Injectable, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reactivo } from './entities/reactivo.entity';

@Injectable()
export class ReactivosService {
  constructor(
    @InjectRepository(Reactivo)
    private readonly repository: Repository<Reactivo>,
  ) {}

  async crear(datos: Partial<Reactivo>) {
    if (datos.numeroCas) {
      const existente = await this.repository.findOne({
        where: { numeroCas: datos.numeroCas },
      });

      if (existente) {
        throw new ConflictException('El número CAS ya está registrado');
      }
    }

    const reactivo = this.repository.create(datos);
    return this.repository.save(reactivo);
  }

  async listar() {
    return this.repository.find({
      order: { nombre: 'ASC' },
    });
  }
}
