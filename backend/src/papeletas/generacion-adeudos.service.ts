import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';

import { AuditoriaService } from '../motpi-engine/auditoria.service';
import { EngineService } from '../motpi-engine/engine.service';
import type { EvaluacionPapeleta } from '../motpi-engine/politicas/tipos';
import type { SolicitudPrestamo } from '../prestamos/entities/solicitud-prestamo.entity';
import { Adeudo, TipoAdeudo } from './entities/adeudo.entity';
import type { DetallePapeleta } from './entities/detalle-papeleta.entity';
import { CONTEXTO_ALMACEN } from './evaluacion-almacen';

interface DatosAdeudo {
  solicitud: SolicitudPrestamo;
  detalle: DetallePapeleta;
  tipo: TipoAdeudo;
  cantidad: number;
  descripcion: string;
  /** Encargado que revisó el material; nulo si lo generó el sistema. */
  idResponsable: string | null;
}

/** Única puerta para crear adeudos: siempre pasan por el motor y se auditan. */
@Injectable()
export class GeneracionAdeudosService {
  constructor(
    private readonly engine: EngineService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * Genera el adeudo si las políticas lo permiten. Un consumible con consumo
   * autorizado nunca lo genera, venga de donde venga la llamada.
   *
   * @returns Si se creó el adeudo.
   */
  async generar(datos: DatosAdeudo, manager: EntityManager): Promise<boolean> {
    const { solicitud, detalle, tipo, cantidad, descripcion } = datos;
    const { usuario } = solicitud;
    const ahora = new Date();
    const evaluacion: EvaluacionPapeleta = {
      accion: 'GENERAR_ADEUDO',
      // El sujeto es quien contrae el adeudo, no quien lo registra.
      sujeto: {
        id: usuario.id_usuario,
        rol: solicitud.rol_solicitante,
        nivelCarrera: usuario.nivel_carrera,
        condicionAcademica: usuario.condicion_academica,
      },
      recursos: [
        {
          id: detalle.id_detalle,
          tipo: detalle.material ? 'MATERIAL' : 'REACTIVO',
          nombre: (detalle.material ?? detalle.reactivo)!.nombre,
          unidad: detalle.unidad,
          cantidadSolicitada: cantidad,
          cantidadDisponible: 0,
          soloDocente: false,
          entregaInmediata: false,
          consumible: detalle.consumible,
        },
      ],
      contexto: {
        ...CONTEXTO_ALMACEN,
        ahora,
        fechaEntrega: solicitud.fecha_entrega_real ?? ahora,
        estadoPapeleta: solicitud.estado,
        tipoAdeudo: tipo,
        plazoVencido:
          detalle.fecha_limite_devolucion !== null &&
          detalle.fecha_limite_devolucion < ahora,
      },
    };
    const resultado = this.engine.evaluarPapeleta(evaluacion);

    await this.auditoria.registrar(
      {
        origen: 'GENERACION_ADEUDO',
        idUsuario: datos.idResponsable,
        idSolicitud: solicitud.id_solicitud,
        evaluacion: { ...evaluacion, recurso: evaluacion.recursos },
        resultado: {
          ...resultado,
          justificacion: `${resultado.justificacion} ${descripcion}`,
        },
      },
      manager,
    );
    if (resultado.decision === 'DENEGADO') return false;

    await manager.getRepository(Adeudo).insert({
      usuario: { id_usuario: usuario.id_usuario },
      detalle: { id_detalle: detalle.id_detalle },
      tipo,
      cantidad,
      descripcion,
    });
    return true;
  }
}
