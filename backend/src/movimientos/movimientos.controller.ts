import { Controller, Get } from '@nestjs/common';
import { MovimientosService } from './movimientos.service';

@Controller('api/v1/movimientos')
export class MovimientosController {
  constructor(private readonly service: MovimientosService) {}

  @Get()
  listar() {
    return this.service.listar();
  }
}
