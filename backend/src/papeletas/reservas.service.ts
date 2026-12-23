import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

import { Material } from '../materiales/entities/material.entity';
import { TokenAuditService } from '../motpi-engine/token-audit.service';
import { AsignacionLote } from './entities/asignacion-lote.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';

/** Devuelve al inventario lo apartado por una papeleta que no se entregará. */
@Injectable()
export class ReservasService {
  constructor(private readonly tokens: TokenAuditService) {}

  /**
   * Quien llama debe haber cambiado antes el estado de la papeleta en la misma
   * transacción: eso garantiza que se libere una sola vez.
   */
  async liberar(idSolicitud: string, manager: EntityManager): Promise<void> {
    const detalles = await manager.getRepository(DetallePapeleta).find({
      where: { solicitud: { id_solicitud: idSolicitud } },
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

    await this.tokens.revocar(idSolicitud, manager);
  }
}
