import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import type { SessionRequest } from '../../auth/guards/jwt-auth.guard';
import { ROL, normalizarRol } from '../../auth/roles';
import { LotesController } from '../../lotes/lotes.controller';
import { PesajesController } from '../../pesajes/pesajes.controller';
import { ReactivosController } from '../../reactivos/reactivos.controller';

const INVENTARIO = new Set<unknown>([
  LotesController,
  PesajesController,
  ReactivosController,
]);

const SOLICITANTES: string[] = [ROL.ALUMNO, ROL.DOCENTE];

/**
 * Impide que alumnos y docentes modifiquen el inventario químico.
 *
 * Esos controladores no restringen roles. La regla vive aquí para no alterar
 * los módulos del almacén: los demás roles conservan su acceso original.
 */
@Injectable()
export class InventarioSoloLecturaGuard implements CanActivate {
  canActivate(contexto: ExecutionContext): boolean {
    const peticion = contexto
      .switchToHttp()
      .getRequest<SessionRequest & { method: string }>();

    if (
      INVENTARIO.has(contexto.getClass()) &&
      peticion.method !== 'GET' &&
      peticion.user &&
      SOLICITANTES.includes(normalizarRol(peticion.user.rol))
    ) {
      throw new ForbiddenException(
        'Alumnos y docentes no pueden modificar el inventario.',
      );
    }
    return true;
  }
}
