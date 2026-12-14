import { Body, Controller, Get, Post } from '@nestjs/common';
import { PesajesService } from './pesajes.service';
import { CrearPesajeDto } from './dto/crear-pesaje.dto';

@Controller('api/v1/pesajes')
export class PesajesController {
  constructor(private readonly service: PesajesService) {}

  @Post()
  crear(@Body() datos: CrearPesajeDto) {
    return this.service.crear(datos);
  }

  @Get()
  listar() {
    return this.service.listar();
  }
}
