import { Injectable } from '@nestjs/common';
import { DataSource, FindOptionsWhere } from 'typeorm';

import { Adeudo } from './entities/adeudo.entity';
import { VencimientosService } from './vencimientos.service';

/** Consulta de adeudos: propios o de todo el almacén. */
@Injectable()
export class AdeudosService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly vencimientos: VencimientosService,
  ) {}

  async listar(idUsuario: string) {
    await this.vencimientos.generarAdeudos();
    return this.consultar({ usuario: { id_usuario: idUsuario } });
  }

  /** Todos los adeudos, con la persona que debe; para el almacén. */
  async listarTodos() {
    await this.vencimientos.generarAdeudos();
    return this.consultar({});
  }

  private async consultar(where: FindOptionsWhere<Adeudo>) {
    const registros = await this.dataSource.getRepository(Adeudo).find({
      where,
      relations: {
        usuario: true,
        liquido: true,
        detalle: { solicitud: true, material: true },
      },
      order: { fecha_creacion: 'DESC' },
    });

    return {
      success: true,
      pendientes: registros.filter((a) => a.estado === 'PENDIENTE').length,
      adeudos: registros.map((a) => ({
        id: a.id_adeudo,
        tipo: a.tipo,
        folio: a.detalle.solicitud.folio!,
        material: a.detalle.material!.nombre,
        cantidad: a.cantidad,
        descripcion: a.descripcion,
        estado: a.estado,
        fechaCreacion: a.fecha_creacion,
        fechaLiquidacion: a.fecha_liquidacion,
        notaLiquidacion: a.nota_liquidacion,
        persona: {
          nombre: `${a.usuario.nombre} ${a.usuario.apellido}`,
          numeroRegistro: a.usuario.matricula,
        },
      })),
    };
  }
}
