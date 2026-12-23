import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import { MINUTO_MS } from '../common/fechas';
import { AuditoriaService } from '../motpi-engine/auditoria.service';
import { TOLERANCIA_ENTREGA_MINUTOS } from '../motpi-engine/politicas/reglas-alumno';
import {
  EstadoSolicitud,
  SolicitudPrestamo,
} from '../prestamos/entities/solicitud-prestamo.entity';
import { ReservasService } from './reservas.service';
import { VencimientosService } from './vencimientos.service';

/** Incluye PENDIENTE: sin visto bueno también hay material apartado. */
const POR_RECOGER = [
  EstadoSolicitud.PENDIENTE,
  EstadoSolicitud.AUTORIZADA,
  EstadoSolicitud.EN_PREPARACION,
];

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
    private readonly reservas: ReservasService,
    private readonly vencimientos: VencimientosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  onApplicationBootstrap() {
    this.temporizador = setInterval(() => {
      this.cancelarVencidas()
        .then(() => this.vencimientos.generarAdeudos())
        .catch((error: unknown) =>
          this.logger.error('No se pudieron revisar los vencimientos', error),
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
        estados: POR_RECOGER,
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
          motivo_cancelacion: () =>
            `CASE WHEN estado = 'PENDIENTE'
              THEN 'El docente no dio su visto bueno antes de la entrega.'
              ELSE 'No se recogió dentro de los ${TOLERANCIA_ENTREGA_MINUTOS} minutos de tolerancia.'
            END`,
        })
        .where('id_solicitud = :id', { id })
        .andWhere('estado IN (:...estados)', {
          estados: POR_RECOGER,
        })
        .execute();
      if (cambio.affected !== 1) return false;

      await this.reservas.liberar(id, manager);

      const { motivo_cancelacion, folio } = await manager
        .getRepository(SolicitudPrestamo)
        .findOneOrFail({ where: { id_solicitud: id } });
      await this.auditoria.registrar(
        {
          origen: 'CANCELACION_TOLERANCIA',
          idUsuario: null,
          idSolicitud: id,
          evaluacion: {
            sujeto: { sistema: 'MOTPI' },
            accion: 'CANCELAR_PAPELETA',
            recurso: { folio },
            contexto: { ahora },
          },
          // La cancelación automática está permitida; se justifica con el motivo.
          resultado: {
            decision: 'PERMITIDO',
            justificacion: motivo_cancelacion!,
          },
        },
        manager,
      );
      return true;
    });
  }
}
