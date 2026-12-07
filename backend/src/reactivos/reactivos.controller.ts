import { Body, Controller, Get, Post } from '@nestjs/common';
import { ReactivosService } from './reactivos.service';

@Controller('api/v1/reactivos')
export class ReactivosController {
  constructor(private readonly service: ReactivosService) {}

  @Post()
  crear(@Body() datos: any) {
    return this.service.crear(datos);
  }

  @Get()
  listar() {
    return this.service.listar();
  }
}
