import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator';
import type { SessionRequest } from '../auth/guards/jwt-auth.guard';
import { ROL } from '../auth/roles';
import { AdeudosService } from './adeudos.service';
import { DevolucionesService } from './devoluciones.service';
import {
  DevolverPapeletaDto,
  EntregarPapeletaDto,
  LiquidarAdeudoDto,
  VerificarTokenDto,
} from './dto/papeleta.dto';
import { OperacionPapeletasService } from './operacion.service';

enum EstadoPrestamo {
  ACTIVO = 'ACTIVO',
  DEVUELTO = 'DEVUELTO',
}

/** Entrega y devolución de material, a cargo del encargado de almacén. */
@Roles(ROL.ENCARGADO, ROL.ADMINISTRADOR)
@Controller('api/v1/almacen')
export class OperacionPapeletasController {
  constructor(
    private readonly operacion: OperacionPapeletasService,
    private readonly devoluciones: DevolucionesService,
    private readonly adeudos: AdeudosService,
  ) {}

  // --- Entregas ---

  @Get('papeletas')
  porEntregar() {
    return this.operacion.porEntregar();
  }

  /** Identifica el comprobante escaneado sin consumirlo. */
  @HttpCode(200)
  @Post('papeletas/verificar')
  verificar(@Body() dto: VerificarTokenDto) {
    return this.operacion.verificar(dto.token);
  }

  /** La papeleta se identifica por el token del comprobante, no por su id. */
  @HttpCode(200)
  @Post('papeletas/entregar')
  entregar(@Body() dto: EntregarPapeletaDto, @Req() req: SessionRequest) {
    return this.operacion.entregar(dto, req.user!.sub);
  }

  @HttpCode(200)
  @Post('papeletas/:id/preparar')
  preparar(@Param('id', ParseUUIDPipe) id: string, @Req() req: SessionRequest) {
    return this.operacion.preparar(id, req.user!);
  }

  @HttpCode(200)
  @Post('usuarios/:id/huella')
  registrarHuella(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: SessionRequest,
  ) {
    return this.operacion.registrarHuella(id, req.user!.sub);
  }

  // --- Devoluciones ---

  @Get('prestamos')
  prestamos(
    @Query('estado', new ParseEnumPipe(EstadoPrestamo, { optional: true }))
    estado: EstadoPrestamo = EstadoPrestamo.ACTIVO,
  ) {
    return this.devoluciones.prestamos(estado);
  }

  /** Admite devoluciones parciales. */
  @HttpCode(200)
  @Post('papeletas/:id/devolver')
  devolver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DevolverPapeletaDto,
    @Req() req: SessionRequest,
  ) {
    return this.devoluciones.devolver(id, dto, req.user!);
  }

  // --- Adeudos ---

  @Get('adeudos')
  listarAdeudos() {
    return this.adeudos.listarTodos();
  }

  @HttpCode(200)
  @Post('adeudos/:id/liquidar')
  liquidar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LiquidarAdeudoDto,
    @Req() req: SessionRequest,
  ) {
    return this.devoluciones.liquidar(id, dto, req.user!);
  }
}
