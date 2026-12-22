import { Body, Controller, Get, Post } from '@nestjs/common';
import { PesajesService } from './pesajes.service';
import { CrearPesajeDto } from './dto/crear-pesaje.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { ROL } from '../auth/roles';

@Controller('api/v1/pesajes')
export class PesajesController {
  constructor(private readonly service: PesajesService) {}

  // Un alumno autenticado no debe poder alterar el inventario.
  @Roles(ROL.ENCARGADO, ROL.ADMINISTRADOR)
  @Post()
  crear(@Body() datos: CrearPesajeDto) {
    return this.service.crear(datos);
  }

  @Get()
  listar() {
    return this.service.listar();
  }
}
