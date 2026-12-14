import { Controller, Get, Query } from '@nestjs/common';
import { MovimientosService } from './movimientos.service';

@Controller('api/v1/movimientos')
export class MovimientosController {
  constructor(private readonly service: MovimientosService) {}

  @Get()
  listar(
    @Query('fechaInicio') fechaInicio?: string,
    @Query('fechaFin') fechaFin?: string,
    @Query('tipo') tipo?: string,
    @Query('idReactivo') idReactivo?: string,
    @Query('idLote') idLote?: string,
  ) {
    return this.service.listar({
      fechaInicio,
      fechaFin,
      tipo,
      idReactivo,
      idLote,
    });
  }
}
