import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import { AuditoriaMotpi } from './entities/auditoria-motpi.entity';

export type OrigenEvaluacion =
  | 'EVALUACION_DIRECTA'
  | 'PRESTAMO_EQUIPO'
  | 'VALIDACION_PREVIA'
  | 'ENVIO_PAPELETA'
  | 'MODIFICACION_PAPELETA'
  | 'REVISION_DOCENTE'
  | 'PREPARACION_PAPELETA'
  | 'ENTREGA_PAPELETA'
  | 'CANCELACION_TOLERANCIA'
  | 'REGISTRO_HUELLA'
  | 'DEVOLUCION_MATERIAL'
  | 'GENERACION_ADEUDO'
  | 'LIQUIDACION_ADEUDO';

export interface RegistroAuditoria {
  origen: OrigenEvaluacion;
  /** Usuario autenticado que provocó la evaluación. */
  idUsuario: string | null;
  idSolicitud?: string | null;
  evaluacion: {
    sujeto: object;
    accion: string;
    recurso: object;
    contexto: object;
  };
  resultado: { decision: string; justificacion: string; reglas?: object[] };
}

/** Registra cada evaluación del motor, permitida o denegada. */
@Injectable()
export class AuditoriaService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * @param manager Transacción en curso. Se usa al enviar una papeleta para que
   * decisión y auditoría se guarden juntas o no se guarde ninguna.
   */
  async registrar(
    r: RegistroAuditoria,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<void> {
    await manager.getRepository(AuditoriaMotpi).insert({
      origen: r.origen,
      id_usuario: r.idUsuario,
      id_solicitud: r.idSolicitud ?? null,
      accion: r.evaluacion.accion,
      sujeto: r.evaluacion.sujeto,
      recurso: r.evaluacion.recurso,
      contexto: r.evaluacion.contexto,
      decision: r.resultado.decision,
      justificacion: r.resultado.justificacion,
      reglas: r.resultado.reglas ?? [],
    });
  }
}
