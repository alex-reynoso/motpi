import { Body, Controller, Get, Post } from '@nestjs/common';
import { ReactivosService } from './reactivos.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { ROL } from '../auth/roles';

@Controller('api/v1/reactivos')
export class ReactivosController {
  constructor(private readonly service: ReactivosService) {}

  // Un alumno autenticado no debe poder alterar el inventario.
  @Roles(ROL.ENCARGADO, ROL.ADMINISTRADOR)
  @Post()
  crear(@Body() datos: any) {
    return this.service.crear(datos);
  }

  @Get()
  listar() {
    return this.service.listar();
  }
}
