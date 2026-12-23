import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator';
import type { SessionRequest } from '../auth/guards/jwt-auth.guard';
import { ROL } from '../auth/roles';
import { AdeudosService } from './adeudos.service';
import { AlumnoService } from './alumno.service';
import { CatalogoService } from './catalogo.service';
import { CrearPapeletaDto, ModificarPapeletaDto } from './dto/papeleta.dto';
import { PapeletasService } from './papeletas.service';

/** Todo lo que puede hacer un alumno, siempre sobre sus propios datos. */
@Roles(ROL.ALUMNO)
@Controller('api/v1/alumno')
export class AlumnoController {
  constructor(
    private readonly alumno: AlumnoService,
    private readonly misAdeudos: AdeudosService,
    private readonly catalogo: CatalogoService,
    private readonly papeletas: PapeletasService,
  ) {}

  @Get('perfil')
  perfil(@Req() req: SessionRequest) {
    return this.alumno.perfil(req.user!.sub);
  }

  @Get('practicas')
  practicas(@Req() req: SessionRequest) {
    return this.alumno.practicas(req.user!.sub);
  }

  @Get('catalogo')
  listarCatalogo() {
    return this.catalogo.listar();
  }

  @Get('catalogo/qr/:codigo')
  buscarPorQr(@Param('codigo') codigo: string) {
    return this.catalogo.buscarPorQr(codigo);
  }

  /** Evalúa sin guardar; la usa el formulario mientras se llena. */
  @HttpCode(200)
  @Post('papeletas/validar')
  validar(@Body() dto: CrearPapeletaDto, @Req() req: SessionRequest) {
    return this.papeletas.validar(dto, req.user!.sub);
  }

  /** Responde 201 también si se deniega: la papeleta denegada se registra. */
  @Post('papeletas')
  crear(@Body() dto: CrearPapeletaDto, @Req() req: SessionRequest) {
    return this.papeletas.crear(dto, req.user!.sub);
  }

  @Get('papeletas')
  listar(@Req() req: SessionRequest) {
    return this.papeletas.listar(req.user!.sub);
  }

  @Get('papeletas/:id')
  obtener(@Param('id', ParseUUIDPipe) id: string, @Req() req: SessionRequest) {
    return this.papeletas.obtener(id, req.user!.sub);
  }

  /** Siempre responde 422: la papeleta enviada es inmutable. */
  @Patch('papeletas/:id')
  modificar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModificarPapeletaDto,
    @Req() req: SessionRequest,
  ) {
    return this.papeletas.modificar(id, dto.articulos, req.user!.sub);
  }

  @Get('papeletas/:id/comprobante')
  comprobante(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: SessionRequest,
  ) {
    return this.papeletas.comprobante(id, req.user!.sub);
  }

  @Get('adeudos')
  adeudos(@Req() req: SessionRequest) {
    return this.misAdeudos.listar(req.user!.sub);
  }
}
