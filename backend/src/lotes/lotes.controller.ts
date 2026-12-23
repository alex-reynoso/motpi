import { Body, Controller, Get, Post, Param, Query } from '@nestjs/common';
import { LotesService } from './lotes.service';

@Controller('api/v1/lotes')
export class LotesController {
  constructor(private readonly service: LotesService) {}

  @Post()
  crear(@Body() datos: any) {
    return this.service.crear(datos);
  }

  @Get('recomendacion/:idReactivo')
  recomendar(
    @Param('idReactivo') idReactivo: string,
    @Query('metodo') metodo: string = 'FEFO',
  ) {
    return this.service.recomendar(idReactivo, metodo);
  }

  @Get()
  listar() {
    return this.service.listar();
  }
}
