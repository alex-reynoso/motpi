import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import { fechaHoraLegible } from '../common/fechas';
import { Prestamo } from '../prestamos/entities/prestamo.entity';
import { SolicitudPrestamo } from '../prestamos/entities/solicitud-prestamo.entity';
import { Adeudo } from './entities/adeudo.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';
import { GeneracionAdeudosService } from './generacion-adeudos.service';
import { piezasPendientes } from './plazos';

/** Controla el plazo de cada material y genera adeudos por no devolverlo. */
@Injectable()
export class VencimientosService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly adeudos: GeneracionAdeudosService,
  ) {}

  /**
   * Registra un adeudo por cada material cuyo plazo venció. Corre cada minuto y
   * antes de consultar adeudos.
   */
  async generarAdeudos(): Promise<void> {
    const ahora = new Date();
    // Filtro previo: solo préstamos con algún renglón vencido y sin adeudo.
    const prestamos: { id: string }[] = await this.dataSource.query(
      `SELECT DISTINCT p.id_solicitud AS id
       FROM prestamos p
       JOIN solicitudes_prestamo s ON s.id_solicitud = p.id_solicitud
       JOIN detalle_papeleta d ON d.id_solicitud = s.id_solicitud
       WHERE p.estado = 'ACTIVO' AND s.tipo = 'PAPELETA' AND NOT d.consumible
         AND d.fecha_limite_devolucion < $1
         AND d.cantidad > (
           SELECT COALESCE(SUM(v.cantidad), 0) FROM devoluciones_detalle v
           WHERE v.id_detalle = d.id_detalle
         )
         AND NOT EXISTS (
           SELECT 1 FROM adeudos a
           WHERE a.id_detalle = d.id_detalle AND a.tipo = 'NO_DEVUELTO'
         )`,
      [ahora],
    );

    for (const { id } of prestamos) {
      await this.dataSource.transaction(async (manager) => {
        // La devolución bloquea la misma fila: así no se genera un adeudo por
        // algo que se está recibiendo en este momento.
        const prestamo = await this.bloquearPrestamo(id, manager);
        if (!prestamo) return;

        const { solicitud, detalles } = await this.cargar(id, manager);
        for (const d of detalles) {
          const limite = d.fecha_limite_devolucion;
          const pendientes = piezasPendientes(d);
          if (!limite || limite >= ahora || pendientes === 0) continue;
          // Otra revisión pudo generarlo mientras esta esperaba el bloqueo.
          const existe = await manager.getRepository(Adeudo).existsBy({
            detalle: { id_detalle: d.id_detalle },
            tipo: 'NO_DEVUELTO',
          });
          if (existe) continue;

          await this.adeudos.generar(
            {
              solicitud,
              detalle: d,
              tipo: 'NO_DEVUELTO',
              cantidad: pendientes,
              descripcion: `El plazo de ${d.horas_prestamo} horas venció el ${fechaHoraLegible(limite)}.`,
              idResponsable: null,
            },
            manager,
          );
        }
      });
    }
  }

  /** @returns El préstamo activo, bloqueado hasta terminar la transacción. */
  bloquearPrestamo(idSolicitud: string, manager: EntityManager) {
    return manager.getRepository(Prestamo).findOne({
      where: { solicitud: { id_solicitud: idSolicitud }, estado: 'ACTIVO' },
      lock: { mode: 'pessimistic_write' },
    });
  }

  /** Papeleta con sus renglones retornables y lo ya devuelto. */
  async cargar(idSolicitud: string, manager: EntityManager) {
    const solicitud = await manager
      .getRepository(SolicitudPrestamo)
      .findOneOrFail({
        where: { id_solicitud: idSolicitud },
        relations: { usuario: true },
      });
    const detalles = await manager.getRepository(DetallePapeleta).find({
      where: { solicitud: { id_solicitud: idSolicitud }, consumible: false },
      relations: { material: true, devoluciones: true },
      // Orden fijo de bloqueo de materiales, para evitar interbloqueos.
      order: { material: { id_material: 'ASC' } },
    });
    return { solicitud, detalles };
  }
}
