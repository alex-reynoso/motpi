import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { Adeudo } from './entities/adeudo.entity';
import { PapeletasService } from './papeletas.service';

/** Adeudos propios, de alumno o de docente. */
@Injectable()
export class AdeudosService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly papeletas: PapeletasService,
  ) {}

  /**
   * Adeudos registrados más los retrasos vigentes. El retraso se calcula al
   * consultar, así desaparece en cuanto se registra la devolución.
   */
  async listar(idUsuario: string) {
    const registrados = await this.dataSource.getRepository(Adeudo).find({
      where: { usuario: { id_usuario: idUsuario } },
      relations: { detalle: { solicitud: true, material: true } },
      order: { fecha_creacion: 'DESC' },
    });
    const { papeletas } = await this.papeletas.listar(idUsuario);

    const adeudos = [
      ...papeletas
        .filter((p) => p.prestamo?.vencido)
        .map((p) => ({
          id: `retraso-${p.id}`,
          tipo: 'RETRASO',
          folio: p.folio,
          material: p.articulos
            .filter((a) => !a.consumible)
            .map((a) => a.nombre)
            .join(', '),
          cantidad: null as number | null,
          descripcion: 'Devolución vencida. Entrega el material en el almacén.',
          estado: 'PENDIENTE',
          fechaCreacion: p.prestamo!.fechaLimite,
          fechaLiquidacion: null as Date | null,
        })),
      ...registrados.map((a) => ({
        id: a.id_adeudo,
        tipo: a.tipo,
        folio: a.detalle.solicitud.folio!,
        material: a.detalle.material!.nombre,
        cantidad: a.cantidad,
        descripcion: a.descripcion,
        estado: a.estado,
        fechaCreacion: a.fecha_creacion,
        fechaLiquidacion: a.fecha_liquidacion,
      })),
    ];
    return {
      success: true,
      pendientes: adeudos.filter((a) => a.estado === 'PENDIENTE').length,
      adeudos,
    };
  }
}
