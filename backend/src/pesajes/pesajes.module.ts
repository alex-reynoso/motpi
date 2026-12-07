import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Pesaje } from './entities/pesaje.entity';
import { Lote } from '../lotes/entities/lote.entity';
import { PesajesController } from './pesajes.controller';
import { PesajesService } from './pesajes.service';

@Module({
  imports: [TypeOrmModule.forFeature([Pesaje, Lote])],
  controllers: [PesajesController],
  providers: [PesajesService],
  exports: [PesajesService],
})
export class PesajesModule {}
