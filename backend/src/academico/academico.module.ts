
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Materia } from './entities/materias.entity';
import { Inscripcion } from './entities/inscripciones.entity';
import { Practica } from './entities/practicas.entity';
import { AcademicoController } from './academico.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Materia, Inscripcion, Practica]),
  ],
  controllers: [AcademicoController],
  exports: [
    TypeOrmModule,
  ],
})
export class AcademicoModule {}
