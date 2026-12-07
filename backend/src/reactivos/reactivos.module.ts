import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reactivo } from './entities/reactivo.entity';
import { ReactivosController } from './reactivos.controller';
import { ReactivosService } from './reactivos.service';

@Module({
  imports: [TypeOrmModule.forFeature([Reactivo])],
  controllers: [ReactivosController],
  providers: [ReactivosService],
  exports: [ReactivosService],
})
export class ReactivosModule {}
