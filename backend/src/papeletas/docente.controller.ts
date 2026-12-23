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
import { CatalogoService } from './catalogo.service';
import { DocenteService } from './docente.service';
import {
  CrearPracticaDto,
  EditarPracticaDto,
  RechazarPapeletaDto,
} from './dto/docente.dto';
import { CrearPapeletaDto } from './dto/papeleta.dto';
import { PapeletasService } from './papeletas.service';
import { RevisionService } from './revision.service';

/** Todo lo que puede hacer un docente. */
@Roles(ROL.DOCENTE)
@Controller('api/v1/docente')
export class DocenteController {
  constructor(
    private readonly docente: DocenteService,
    private readonly revision: RevisionService,
    private readonly catalogo: CatalogoService,
    private readonly papeletas: PapeletasService,
    private readonly misAdeudos: AdeudosService,
  ) {}

  @Get('perfil')
  perfil(@Req() req: SessionRequest) {
    return this.docente.perfil(req.user!.sub);
  }

  @Get('grupos')
  grupos(@Req() req: SessionRequest) {
    return this.docente.grupos(req.user!.sub);
  }

  // --- Prácticas de sus materias ---

  @Get('practicas')
  practicas(@Req() req: SessionRequest) {
    return this.docente.practicas(req.user!.sub);
  }

  @Post('practicas')
  crearPractica(@Body() dto: CrearPracticaDto, @Req() req: SessionRequest) {
    return this.docente.crearPractica(dto, req.user!.sub);
  }

  @Patch('practicas/:id')
  editarPractica(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarPracticaDto,
    @Req() req: SessionRequest,
  ) {
    return this.docente.editarPractica(id, dto, req.user!.sub);
  }

  // --- Papeletas de sus alumnos ---

  @Get('revisiones')
  revisiones(@Req() req: SessionRequest) {
    return this.revision.listar(req.user!.sub);
  }

  @HttpCode(200)
  @Post('revisiones/:id/aprobar')
  aprobar(@Param('id', ParseUUIDPipe) id: string, @Req() req: SessionRequest) {
    return this.revision.aprobar(id, req.user!.sub);
  }

  @HttpCode(200)
  @Post('revisiones/:id/rechazar')
  rechazar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RechazarPapeletaDto,
    @Req() req: SessionRequest,
  ) {
    return this.revision.rechazar(id, req.user!.sub, dto.motivo);
  }

  // --- Papeletas propias: mismas rutas que el alumno ---

  @Get('catalogo')
  listarCatalogo() {
    return this.catalogo.listar();
  }

  @Get('catalogo/qr/:codigo')
  buscarPorQr(@Param('codigo') codigo: string) {
    return this.catalogo.buscarPorQr(codigo);
  }

  @HttpCode(200)
  @Post('papeletas/validar')
  validar(@Body() dto: CrearPapeletaDto, @Req() req: SessionRequest) {
    return this.papeletas.validar(dto, req.user!.sub);
  }

  @Post('papeletas')
  crear(@Body() dto: CrearPapeletaDto, @Req() req: SessionRequest) {
    return this.papeletas.crear(dto, req.user!.sub);
  }

  @Get('papeletas')
  listar(@Req() req: SessionRequest) {
    return this.papeletas.listar(req.user!.sub);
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
