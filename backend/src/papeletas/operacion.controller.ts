import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator';
import type { SessionRequest } from '../auth/guards/jwt-auth.guard';
import { ROL } from '../auth/roles';
import { DevolverPapeletaDto, EntregarPapeletaDto } from './dto/papeleta.dto';
import { OperacionPapeletasService } from './operacion.service';

/** Contrato para la futura interfaz del encargado de almacén. */
@Roles(ROL.ENCARGADO, ROL.ADMINISTRADOR)
@Controller('api/v1/almacen')
export class OperacionPapeletasController {
  constructor(private readonly operacion: OperacionPapeletasService) {}

  @HttpCode(200)
  @Post('papeletas/:id/preparar')
  preparar(@Param('id', ParseUUIDPipe) id: string) {
    return this.operacion.preparar(id);
  }

  /** La papeleta se identifica por el token del comprobante, no por su id. */
  @HttpCode(200)
  @Post('papeletas/entregar')
  entregar(@Body() dto: EntregarPapeletaDto, @Req() req: SessionRequest) {
    return this.operacion.entregar(dto, req.user!.sub);
  }

  @HttpCode(200)
  @Post('papeletas/:id/devolver')
  devolver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DevolverPapeletaDto,
  ) {
    return this.operacion.devolver(id, dto);
  }

  @HttpCode(200)
  @Post('adeudos/:id/liquidar')
  liquidar(@Param('id', ParseUUIDPipe) id: string) {
    return this.operacion.liquidarAdeudo(id);
  }
}
