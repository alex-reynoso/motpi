import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import { MINUTO_MS } from '../common/fechas';
import { Material } from '../materiales/entities/material.entity';
import { TOLERANCIA_ENTREGA_MINUTOS } from '../motpi-engine/politicas/reglas-alumno';
import { TokenAuditService } from '../motpi-engine/token-audit.service';
import {
  EstadoSolicitud,
  SolicitudPrestamo,
} from '../prestamos/entities/solicitud-prestamo.entity';
import { AsignacionLote } from './entities/asignacion-lote.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';

/**
 * Cancela papeletas no recogidas dentro de la tolerancia y libera lo apartado.
 *
 * Corre cada minuto y también antes de cada consulta del alumno, para que
 * nunca vea como vigente una papeleta que ya venció.
 */
@Injectable()
export class ToleranciaService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ToleranciaService.name);
  private temporizador?: NodeJS.Timeout;

  constructor(
    private readonly dataSource: DataSource,
    private readonly tokens: TokenAuditService,
  ) {}

  onApplicationBootstrap() {
    this.temporizador = setInterval(() => {
      this.cancelarVencidas().catch((error: unknown) =>
        this.logger.error('No se pudo revisar la tolerancia de entrega', error),
      );
    }, MINUTO_MS);
    this.temporizador.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.temporizador);
  }

  /** @returns Número de papeletas canceladas. */
  async cancelarVencidas(): Promise<number> {
    const ahora = new Date();
    const vencidas = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .createQueryBuilder('s')
      .select('s.id_solicitud', 'id')
      .where("s.tipo = 'PAPELETA'")
      .andWhere('s.estado IN (:...estados)', {
        estados: [EstadoSolicitud.AUTORIZADA, EstadoSolicitud.EN_PREPARACION],
      })
      .andWhere('s.fecha_limite_tolerancia < :ahora', { ahora })
      .getRawMany<{ id: string }>();

    let canceladas = 0;
    for (const { id } of vencidas) {
      if (await this.cancelar(id, ahora)) canceladas++;
    }
    return canceladas;
  }

  private cancelar(id: string, ahora: Date): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      // Repetir la condición en el UPDATE evita liberar dos veces el material
      // si otra revisión o la entrega llegaron primero.
      const cambio = await manager
        .createQueryBuilder()
        .update(SolicitudPrestamo)
        .set({
          estado: EstadoSolicitud.CANCELADA_TOLERANCIA,
          fecha_cancelacion: ahora,
          motivo_cancelacion: `No se recogió dentro de los ${TOLERANCIA_ENTREGA_MINUTOS} minutos de tolerancia.`,
        })
        .where('id_solicitud = :id', { id })
        .andWhere('estado IN (:...estados)', {
          estados: [EstadoSolicitud.AUTORIZADA, EstadoSolicitud.EN_PREPARACION],
        })
        .execute();
      if (cambio.affected !== 1) return false;

      const detalles = await manager.getRepository(DetallePapeleta).find({
        where: { solicitud: { id_solicitud: id } },
        relations: { material: true, asignaciones: true },
      });
      // Mismo orden de bloqueo que al apartar, para evitar interbloqueos.
      const materiales = detalles
        .filter((d) => d.material)
        .sort((a, b) =>
          a.material!.id_material < b.material!.id_material ? -1 : 1,
        );
      for (const d of materiales) {
        await manager
          .getRepository(Material)
          .increment(
            { id_material: d.material!.id_material },
            'existencia_disponible',
            Number(d.cantidad),
          );
      }
      for (const a of detalles.flatMap((d) => d.asignaciones)) {
        await manager
          .getRepository(AsignacionLote)
          .update(a.id_asignacion, { estado: 'LIBERADA' });
      }

      await this.tokens.revocar(id, manager);
      return true;
    });
  }
}
