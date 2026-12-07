import { Body, Controller, Get, Post } from '@nestjs/common';
import { LotesService } from './lotes.service';

@Controller('api/v1/lotes')
export class LotesController {
  constructor(private readonly service: LotesService) {}

  @Post()
  crear(@Body() datos: any) {
    return this.service.crear(datos);
  }

  @Get()
  listar() {
    return this.service.listar();
  }
}
