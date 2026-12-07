import { Body, Controller, Get, Post } from '@nestjs/common';
import { PesajesService } from './pesajes.service';

@Controller('api/v1/pesajes')
export class PesajesController {
  constructor(private readonly service: PesajesService) {}

  @Post()
  crear(@Body() datos: any) {
    return this.service.crear(datos);
  }

  @Get()
  listar() {
    return this.service.listar();
  }
}
