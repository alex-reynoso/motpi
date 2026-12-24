import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import type { SessionPayload } from '../auth/guards/jwt-auth.guard';
import { Material } from '../materiales/entities/material.entity';
import {
  AuditoriaService,
  OrigenEvaluacion,
} from '../motpi-engine/auditoria.service';
import { EngineService } from '../motpi-engine/engine.service';
import { TokenAuditService } from '../motpi-engine/token-audit.service';
import type {
  EvaluacionPapeleta,
  ResultadoPapeleta,
} from '../motpi-engine/politicas/tipos';
import { Prestamo } from '../prestamos/entities/prestamo.entity';
import {
  EstadoSolicitud,
  SolicitudPrestamo,
} from '../prestamos/entities/solicitud-prestamo.entity';
import type {
  DevolucionArticuloDto,
  DevolverPapeletaDto,
  LiquidarAdeudoDto,
} from './dto/papeleta.dto';
import { Adeudo, TipoAdeudo } from './entities/adeudo.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';
import {
  CondicionDevolucion,
  DevolucionDetalle,
} from './entities/devolucion-detalle.entity';
import { CONTEXTO_ALMACEN, sujetoAlmacen } from './evaluacion-almacen';
import { GeneracionAdeudosService } from './generacion-adeudos.service';
import { PapeletasService, RELACIONES_PAPELETA } from './papeletas.service';
import { piezasPendientes, primerPlazo } from './plazos';
import { VencimientosService } from './vencimientos.service';

const ADEUDO_POR_CONDICION: Record<
  Exclude<CondicionDevolucion, CondicionDevolucion.DEVUELTO_OK>,
  { tipo: TipoAdeudo; texto: string }
> = {
  SIN_LIMPIAR: { tipo: 'LIMPIEZA', texto: 'Material devuelto sin limpiar' },
  CON_DAÑO: { tipo: 'DANO', texto: 'Material devuelto con daños' },
  PERDIDO: { tipo: 'PERDIDA', texto: 'Material perdido' },
};

const totalDeclarado = (a: DevolucionArticuloDto) =>
  a.buenas + a.sucias + a.danadas + a.perdidas;

/** Recepción del material prestado y liquidación de adeudos. */
@Injectable()
export class DevolucionesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: EngineService,
    private readonly auditoria: AuditoriaService,
    private readonly papeletas: PapeletasService,
    private readonly vencimientos: VencimientosService,
    private readonly adeudos: GeneracionAdeudosService,
    private readonly tokens: TokenAuditService,
  ) {}

  /** Préstamos de papeletas, primero los que vencen antes. */
  async prestamos(estado: 'ACTIVO' | 'DEVUELTO') {
    await this.vencimientos.generarAdeudos();

    const prestamos = await this.dataSource.getRepository(Prestamo).find({
      where: { estado, solicitud: { tipo: 'PAPELETA' } },
      relations: { solicitud: RELACIONES_PAPELETA },
      order:
        estado === 'ACTIVO'
          ? { fecha_devolucion_prevista: 'ASC' }
          : { fecha_devolucion_real: 'DESC' },
      // El historial completo corresponde a los reportes.
      ...(estado === 'DEVUELTO' ? { take: 100 } : {}),
    });
    return {
      success: true,
      papeletas: await this.papeletas.presentarConPersona(
        prestamos.map((p) => p.solicitud),
      ),
    };
  }

  /**
   * Recibe todo el préstamo o una parte. Las piezas en mal estado generan
   * adeudo; el préstamo se cierra cuando no queda ninguna pendiente.
   */
  async devolver(id: string, dto: DevolverPapeletaDto, sesion: SessionPayload) {
    if (
      new Set(dto.articulos.map((a) => a.idDetalle)).size !==
      dto.articulos.length
    ) {
      throw new BadRequestException(
        'Hay materiales repetidos en la devolución.',
      );
    }
    const recibidos = dto.articulos.filter((a) => totalDeclarado(a) > 0);
    if (recibidos.length === 0) {
      throw new BadRequestException('Indica al menos una pieza.');
    }
    if (
      recibidos.some(
        (a) => a.danadas + a.perdidas > 0 && !a.observaciones?.trim(),
      )
    ) {
      throw new BadRequestException(
        'Describe en observaciones los daños o pérdidas.',
      );
    }

    const salida = await this.dataSource.transaction(async (manager) => {
      // Bloquear el préstamo pone en fila las devoluciones simultáneas.
      const prestamo = await this.vencimientos.bloquearPrestamo(id, manager);
      const existe = await manager.getRepository(SolicitudPrestamo).existsBy({
        id_solicitud: id,
        tipo: 'PAPELETA',
      });
      if (!existe) throw new NotFoundException('Papeleta no encontrada.');

      const renglones = await manager.getRepository(DetallePapeleta).find({
        where: { solicitud: { id_solicitud: id } },
        relations: { material: true, reactivo: true, devoluciones: true },
      });
      const evaluacion = this.evaluacion(
        sesion,
        renglones,
        recibidos,
        prestamo !== null,
      );
      const resultado = this.engine.evaluarPapeleta(evaluacion);
      if (resultado.decision === 'DENEGADO') {
        // Se audita fuera: aquí no se escribió nada.
        return { denegada: { evaluacion, resultado } };
      }
      await this.auditar(
        'DEVOLUCION_MATERIAL',
        id,
        sesion,
        evaluacion,
        resultado,
        manager,
      );
      return {
        recibida: await this.recibir(id, prestamo!, recibidos, sesion, manager),
      };
    });

    if (salida.denegada) {
      const { evaluacion, resultado } = salida.denegada;
      await this.auditar(
        'DEVOLUCION_MATERIAL',
        id,
        sesion,
        evaluacion,
        resultado,
      );
      throw new UnprocessableEntityException(resultado.justificacion);
    }
    return salida.recibida;
  }

  /** La persona limpió, reparó o repuso el material: vuelve a estar disponible. */
  async liquidar(
    idAdeudo: string,
    { nota }: LiquidarAdeudoDto,
    sesion: SessionPayload,
  ) {
    const adeudo = await this.dataSource.getRepository(Adeudo).findOne({
      where: { id_adeudo: idAdeudo },
      relations: { detalle: { material: true, solicitud: true } },
    });
    if (!adeudo) throw new NotFoundException('Adeudo no encontrado.');

    const evaluacion: EvaluacionPapeleta = {
      accion: 'LIQUIDAR_ADEUDO',
      sujeto: sujetoAlmacen(sesion),
      recursos: [],
      contexto: {
        ...CONTEXTO_ALMACEN,
        ahora: new Date(),
        fechaEntrega: adeudo.detalle.solicitud.fecha_entrega_programada!,
        estadoPapeleta: adeudo.detalle.solicitud.estado,
        tipoAdeudo: adeudo.tipo,
        estadoAdeudo: adeudo.estado,
      },
    };
    const resultado = this.engine.evaluarPapeleta(evaluacion);
    await this.auditar(
      'LIQUIDACION_ADEUDO',
      adeudo.detalle.solicitud.id_solicitud,
      sesion,
      { ...evaluacion, recurso: { idAdeudo, cantidad: adeudo.cantidad, nota } },
      resultado,
    );
    if (resultado.decision === 'DENEGADO') {
      throw new UnprocessableEntityException(resultado.justificacion);
    }

    await this.dataSource.transaction(async (manager) => {
      const cambio = await manager.getRepository(Adeudo).update(
        { id_adeudo: idAdeudo, estado: 'PENDIENTE' },
        {
          estado: 'LIQUIDADO',
          fecha_liquidacion: new Date(),
          liquido: { id_usuario: sesion.sub },
          nota_liquidacion: nota.trim(),
        },
      );
      if (cambio.affected !== 1) {
        throw new ConflictException('El adeudo ya fue liquidado.');
      }
      await manager
        .getRepository(Material)
        .increment(
          { id_material: adeudo.detalle.material!.id_material },
          'existencia_disponible',
          adeudo.cantidad,
        );
    });
    return { success: true, id: idAdeudo, estado: 'LIQUIDADO' };
  }

  private evaluacion(
    sesion: SessionPayload,
    renglones: DetallePapeleta[],
    recibidos: DevolucionArticuloDto[],
    prestamoActivo: boolean,
  ): EvaluacionPapeleta {
    const recursos = recibidos.map((a) => {
      const d = renglones.find((r) => r.id_detalle === a.idDetalle);
      if (!d) {
        throw new BadRequestException(
          'Uno de los materiales no pertenece a esta papeleta.',
        );
      }
      return {
        id: d.id_detalle,
        tipo: d.reactivo ? ('REACTIVO' as const) : ('MATERIAL' as const),
        nombre: (d.material ?? d.reactivo)!.nombre,
        unidad: d.unidad,
        cantidadSolicitada: totalDeclarado(a),
        cantidadDisponible: d.consumible ? 0 : piezasPendientes(d),
        soloDocente: false,
        entregaInmediata: false,
        consumible: d.consumible,
      };
    });
    const ahora = new Date();
    return {
      accion: 'DEVOLVER_MATERIAL',
      sujeto: sujetoAlmacen(sesion),
      recursos,
      contexto: {
        ...CONTEXTO_ALMACEN,
        ahora,
        fechaEntrega: ahora,
        estadoPapeleta: null,
        prestamoActivo,
      },
    };
  }

  private async recibir(
    id: string,
    prestamo: Prestamo,
    recibidos: DevolucionArticuloDto[],
    sesion: SessionPayload,
    manager: EntityManager,
  ) {
    const { solicitud, detalles } = await this.vencimientos.cargar(id, manager);
    const token = await this.tokens.buscarPorSolicitud(id, manager);
    let adeudosGenerados = 0;

    // `detalles` viene ordenado por material: mismo orden de bloqueo siempre.
    for (const d of detalles) {
      const a = recibidos.find((x) => x.idDetalle === d.id_detalle);
      if (!a) continue;

      const observaciones = a.observaciones?.trim() || null;
      const partes: [CondicionDevolucion, number][] = [
        [CondicionDevolucion.DEVUELTO_OK, a.buenas],
        [CondicionDevolucion.SIN_LIMPIAR, a.sucias],
        [CondicionDevolucion.CON_DANO, a.danadas],
        [CondicionDevolucion.PERDIDO, a.perdidas],
      ];
      for (const [condicion, cantidad] of partes) {
        if (cantidad === 0) continue;
        const registro = manager.getRepository(DevolucionDetalle).create({
          detalle: { id_detalle: d.id_detalle },
          condicion,
          cantidad,
          observaciones,
          recibio: { id_usuario: sesion.sub },
          token,
        });
        await manager.getRepository(DevolucionDetalle).save(registro);
        d.devoluciones.push(registro);

        if (condicion === CondicionDevolucion.DEVUELTO_OK) {
          await manager
            .getRepository(Material)
            .increment(
              { id_material: d.material!.id_material },
              'existencia_disponible',
              cantidad,
            );
          continue;
        }
        // Lo sucio, dañado o perdido vuelve al inventario al liquidarse.
        const { tipo, texto } = ADEUDO_POR_CONDICION[condicion];
        const generado = await this.adeudos.generar(
          {
            solicitud,
            detalle: d,
            tipo,
            cantidad,
            descripcion: observaciones
              ? `${texto}: ${observaciones}`
              : `${texto}.`,
            idResponsable: sesion.sub,
          },
          manager,
        );
        if (generado) adeudosGenerados++;
      }
      await this.actualizarNoDevuelto(d, manager);
    }

    const pendientes = detalles.filter((d) => piezasPendientes(d) > 0);
    const completa = pendientes.length === 0;
    if (completa) {
      await manager.getRepository(Prestamo).update(prestamo.id_prestamo, {
        estado: 'DEVUELTO',
        fecha_devolucion_real: new Date(),
      });
      await manager
        .getRepository(SolicitudPrestamo)
        .update(id, { estado: EstadoSolicitud.DEVUELTA });
    } else {
      // El préstamo toma el plazo de lo que aún falta.
      await manager.getRepository(Prestamo).update(prestamo.id_prestamo, {
        fecha_devolucion_prevista: primerPlazo(pendientes)!,
      });
    }

    return {
      success: true,
      id,
      folio: solicitud.folio,
      completa,
      piezasPendientes: pendientes.reduce((n, d) => n + piezasPendientes(d), 0),
      adeudosGenerados,
    };
  }

  /** Ajusta o cierra el adeudo por retraso según lo que siga faltando. */
  private async actualizarNoDevuelto(
    d: DetallePapeleta,
    manager: EntityManager,
  ) {
    const faltan = piezasPendientes(d);
    await manager.getRepository(Adeudo).update(
      {
        detalle: { id_detalle: d.id_detalle },
        tipo: 'NO_DEVUELTO',
        estado: 'PENDIENTE',
      },
      faltan > 0
        ? { cantidad: faltan }
        : {
            estado: 'LIQUIDADO',
            fecha_liquidacion: new Date(),
            nota_liquidacion: 'Cerrado al registrar la devolución.',
          },
    );
  }

  private auditar(
    origen: OrigenEvaluacion,
    idSolicitud: string,
    sesion: SessionPayload,
    evaluacion: EvaluacionPapeleta & { recurso?: object },
    resultado: ResultadoPapeleta,
    manager?: EntityManager,
  ) {
    return this.auditoria.registrar(
      {
        origen,
        idUsuario: sesion.sub,
        idSolicitud,
        evaluacion: {
          ...evaluacion,
          recurso: evaluacion.recurso ?? evaluacion.recursos,
        },
        resultado,
      },
      manager,
    );
  }
}
