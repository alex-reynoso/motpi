import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';

import { fechaLocal } from '../common/fechas';
import { Lote } from '../lotes/entities/lote.entity';
import { ordenarLotes } from '../lotes/orden-lotes';
import { Material } from '../materiales/entities/material.entity';
import { Reactivo } from '../reactivos/entities/reactivo.entity';
import { AsignacionLote } from './entities/asignacion-lote.entity';

export type TipoArticulo = 'REACTIVO' | 'MATERIAL';
export type Disponibilidad = 'DISPONIBLE' | 'BAJO' | 'AGOTADO';

export interface LoteDisponible {
  lote: Lote;
  /** Existencia física menos lo apartado por otras papeletas. */
  libre: number;
}

/** Evita residuos binarios al sumar cantidades con tres decimales. */
export const redondear = (n: number) => Math.round(n * 1000) / 1000;

/** Catálogo que consulta el alumno: reactivos y materiales en un solo formato. */
@Injectable()
export class CatalogoService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Lotes con cantidad libre por reactivo, en su orden de consumo (FEFO/FIFO).
   *
   * @param bloquear Bloquea los lotes hasta terminar la transacción, para que
   * dos papeletas simultáneas no aparten la misma existencia.
   */
  async lotesDisponibles(
    reactivos: Reactivo[],
    fechaUso: Date,
    manager: EntityManager = this.dataSource.manager,
    bloquear = false,
  ): Promise<Map<string, LoteDisponible[]>> {
    const resultado = new Map<string, LoteDisponible[]>();
    if (reactivos.length === 0) return resultado;

    const consulta = manager
      .getRepository(Lote)
      .createQueryBuilder('lote')
      .innerJoinAndSelect('lote.reactivo', 'reactivo')
      .where('reactivo.id IN (:...ids)', { ids: reactivos.map((r) => r.id) })
      // Orden fijo de bloqueo para evitar interbloqueos.
      .orderBy('lote.id');
    if (bloquear) consulta.setLock('pessimistic_write', undefined, ['lote']);
    const lotes = await consulta.getMany();

    // Se consulta después de bloquear, para ver lo que apartó quien iba antes.
    const reservas = await manager
      .getRepository(AsignacionLote)
      .createQueryBuilder('a')
      .select('a.id_lote', 'idLote')
      .addSelect('SUM(a.cantidad)', 'reservado')
      .where("a.estado = 'RESERVADA'")
      .groupBy('a.id_lote')
      .getRawMany<{ idLote: string; reservado: string }>();
    const reservado = new Map(
      reservas.map((r) => [r.idLote, Number(r.reservado)]),
    );

    for (const reactivo of reactivos) {
      const propios = lotes.filter((l) => l.reactivo.id === reactivo.id);
      resultado.set(
        reactivo.id,
        ordenarLotes(propios, reactivo.metodoAsignacion, fechaLocal(fechaUso))
          .map((lote) => ({
            lote,
            libre: redondear(
              Number(lote.existenciaActual) - (reservado.get(lote.id) ?? 0),
            ),
          }))
          .filter(({ libre }) => libre > 0),
      );
    }
    return resultado;
  }

  /** Artículos activos, con disponibilidad al momento de la consulta. */
  async listar() {
    const [reactivos, materiales] = await Promise.all([
      this.dataSource
        .getRepository(Reactivo)
        .find({ where: { activo: true }, order: { nombre: 'ASC' } }),
      this.dataSource
        .getRepository(Material)
        .find({ where: { activo: true }, order: { nombre: 'ASC' } }),
    ]);
    const lotes = await this.lotesDisponibles(reactivos, new Date());

    const articulos = [
      ...reactivos.map((r) => this.presentarReactivo(r, lotes.get(r.id) ?? [])),
      ...materiales.map((m) => this.presentarMaterial(m)),
    ];
    return { success: true, total: articulos.length, articulos };
  }

  /** Busca el artículo cuya etiqueta QR se leyó. */
  async buscarPorQr(codigo: string) {
    const valor = codigo.trim().toUpperCase();

    const reactivo = await this.dataSource
      .getRepository(Reactivo)
      .findOne({ where: { codigoQr: valor, activo: true } });
    if (reactivo) {
      const lotes = await this.lotesDisponibles([reactivo], new Date());
      return {
        success: true,
        articulo: this.presentarReactivo(reactivo, lotes.get(reactivo.id)!),
      };
    }

    const material = await this.dataSource
      .getRepository(Material)
      .findOne({ where: { codigo_qr: valor, activo: true } });
    if (material) {
      return { success: true, articulo: this.presentarMaterial(material) };
    }

    throw new NotFoundException('Ningún artículo corresponde a ese código QR.');
  }

  /** Carga los artículos pedidos y falla si alguno no existe o está inactivo. */
  async cargarArticulos(
    ids: { reactivos: string[]; materiales: string[] },
    manager: EntityManager,
    bloquear: boolean,
  ) {
    const reactivos = await manager.getRepository(Reactivo).find({
      where: { id: In(ids.reactivos), activo: true },
    });
    const materiales = await manager.getRepository(Material).find({
      where: { id_material: In(ids.materiales), activo: true },
      order: { id_material: 'ASC' },
      ...(bloquear ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });

    if (
      reactivos.length !== ids.reactivos.length ||
      materiales.length !== ids.materiales.length
    ) {
      throw new NotFoundException(
        'Uno o varios artículos no existen en el catálogo.',
      );
    }
    return { reactivos, materiales };
  }

  private presentarReactivo(r: Reactivo, lotes: LoteDisponible[]) {
    const disponible = redondear(lotes.reduce((n, l) => n + l.libre, 0));
    return {
      id: r.id,
      tipo: 'REACTIVO' as TipoArticulo,
      nombre: r.nombre,
      categoria: 'Reactivos',
      descripcion: r.descripcion,
      unidad: r.unidadMedida,
      consumible: true,
      disponible,
      disponibilidad: this.clasificar(disponible, Number(r.existenciaMinima)),
      soloDocente: r.soloDocente,
      entregaInmediata: r.entregaInmediata,
      horasMaximasPrestamo: null as number | null,
      codigoQr: r.codigoQr,
      seguridad: {
        numeroCas: r.numeroCas,
        formula: r.formulaQuimica,
        clasificacion: r.clasificacionPeligrosidad,
        palabraAdvertencia: r.palabraAdvertencia,
        pictogramas: r.pictogramasGhs,
        frasesH: r.frasesH,
        medidas: r.medidasSeguridad,
      },
      lotes: {
        metodo: r.metodoAsignacion,
        disponibles: lotes.map(({ lote, libre }) => ({
          codigo: lote.codigo,
          fechaCaducidad: lote.fechaCaducidad,
          disponible: libre,
        })),
      },
    };
  }

  private presentarMaterial(m: Material) {
    return {
      id: m.id_material,
      tipo: 'MATERIAL' as TipoArticulo,
      nombre: m.nombre,
      categoria: m.categoria,
      descripcion: m.descripcion,
      unidad: 'PIEZAS',
      consumible: m.consumible,
      disponible: m.existencia_disponible,
      disponibilidad: this.clasificar(
        m.existencia_disponible,
        m.existencia_minima,
      ),
      soloDocente: m.solo_docente,
      entregaInmediata: m.entrega_inmediata,
      horasMaximasPrestamo: m.consumible ? null : m.horas_maximas_prestamo,
      codigoQr: m.codigo_qr,
      seguridad: null,
      lotes: null,
    };
  }

  private clasificar(disponible: number, minimo: number): Disponibilidad {
    if (disponible <= 0) return 'AGOTADO';
    return disponible <= minimo ? 'BAJO' : 'DISPONIBLE';
  }
}
