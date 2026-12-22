
import {
  Body,
  Controller,
  Post,
  Req,
} from '@nestjs/common';

import { EvaluateAccessDto } from './dto/evaluate-access.dto';
import { ConsumeTokenDto } from './dto/consume-token.dto';

import { EngineService } from './engine.service';
import { AuditoriaService } from './auditoria.service';
import { TokenAuditService } from './token-audit.service';

import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { SessionRequest } from '../auth/guards/jwt-auth.guard';

@Controller('api/v1/motpi')
export class EngineController {
  constructor(
    private readonly engineService: EngineService,
    private readonly tokenAuditService: TokenAuditService,
    private readonly auditoria: AuditoriaService,
  ) {}

  @Roles(
    'ADMINISTRADOR_SISTEMA',
    'ENCARGADO_LABORATORIO',
  )
  @Post('evaluate')
  async evaluate(
    @Body() dto: EvaluateAccessDto,
    @Req() req: SessionRequest,
  ) {
    const result = this.engineService.evaluate(dto);

    await this.auditoria.registrar({
      origen: 'EVALUACION_DIRECTA',
      idUsuario: req.user!.sub,
      evaluacion: dto,
      resultado: result,
    });

    return {
      success: true,
      decision: result.decision,
      justificacion: result.justificacion,
    };
  }

  // El JTI es la credencial de esta operación.
  // No requiere el JWT de sesión.
  @Public()
  @Post('consume-token')
  consumeToken(@Body() dto: ConsumeTokenDto) {
    return this.tokenAuditService.consumeToken(dto.token);
  }
}
