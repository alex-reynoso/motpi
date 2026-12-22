import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import { HORA_MS } from '../common/fechas';
import { Lote } from '../lotes/entities/lote.entity';
import { Material } from '../materiales/entities/material.entity';
import { AuditoriaService } from '../motpi-engine/auditoria.service';
import { EngineService } from '../motpi-engine/engine.service';
import type { EvaluacionPapeleta } from '../motpi-engine/politicas/tipos';
import { TokenAuditService } from '../motpi-engine/token-audit.service';
import { Movimiento } from '../movimientos/entities/movimiento.entity';
import { Prestamo } from '../prestamos/entities/prestamo.entity';
import {
  EstadoSolicitud,
  SolicitudPrestamo,
} from '../prestamos/entities/solicitud-prestamo.entity';
import { redondear } from './catalogo.service';
import type {
  DevolverPapeletaDto,
  EntregarPapeletaDto,
} from './dto/papeleta.dto';
import { Adeudo, TipoAdeudo } from './entities/adeudo.entity';
import { AsignacionLote } from './entities/asignacion-lote.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';
import {
  CondicionDevolucion,
  DevolucionDetalle,
} from './entities/devolucion-detalle.entity';
import { VerificacionBiometrica } from './entities/verificacion-biometrica.entity';
import { LectorHuella } from './lector-huella';
import { ToleranciaService } from './tolerancia.service';

const ADEUDO_POR_CONDICION: Record<
  Exclude<CondicionDevolucion, CondicionDevolucion.BUENO>,
  { tipo: TipoAdeudo; texto: string }
> = {
  SUCIO: { tipo: 'LIMPIEZA', texto: 'Material devuelto sin limpiar' },
  DANADO: { tipo: 'DANO', texto: 'Material devuelto con daños' },
  PERDIDO: { tipo: 'PERDIDA', texto: 'Material no devuelto' },
};

/**
 * Transiciones que ejecuta el almacén sobre las papeletas de alumnos.
 *
 * Es el contrato mínimo para completar el ciclo del alumno; la interfaz del
 * encargado corresponde a una fase posterior.
 */
@Injectable()
export class OperacionPapeletasService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: EngineService,
    private readonly auditoria: AuditoriaService,
    private readonly tokens: TokenAuditService,
    private readonly tolerancia: ToleranciaService,
    private readonly lectorHuella: LectorHuella,
  ) {}

  /** AUTORIZADA → EN_PREPARACION: el material pasa a la charola. */
  async preparar(id: string) {
    await this.tolerancia.cancelarVencidas();

    const cambio = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .update(
        {
          id_solicitud: id,
          tipo: 'PAPELETA',
          estado: EstadoSolicitud.AUTORIZADA,
        },
        { estado: EstadoSolicitud.EN_PREPARACION },
      );
    if (cambio.affected !== 1) {
      throw new BadRequestException(
        'Solo se pueden preparar papeletas autorizadas.',
      );
    }
    return { success: true, id, estado: EstadoSolicitud.EN_PREPARACION };
  }

  /**
   * Entrega el material: verifica token e identidad, consume el `jti`,
   * descuenta existencias y abre el préstamo de lo no consumible.
   */
  async entregar(dto: EntregarPapeletaDto, idEncargado: string) {
    await this.tolerancia.cancelarVencidas();

    const { jti, solicitud: referencia } = await this.tokens.verificar(
      dto.token,
    );
    if (referencia.tipo !== 'PAPELETA') {
      throw new BadRequestException('El token no corresponde a una papeleta.');
    }
    const id = referencia.id_solicitud;

    const huella = await this.lectorHuella.verificar(referencia.usuario, {
      simularHuellaValida: dto.simularHuellaValida,
    });
    // Fuera de la transacción: el intento fallido también debe conservarse.
    await this.dataSource.getRepository(VerificacionBiometrica).insert({
      solicitud: { id_solicitud: id },
      ...huella,
    });

    const ahora = new Date();
    const evaluacion: EvaluacionPapeleta = {
      accion: 'RECIBIR_PAPELETA',
      sujeto: {
        id: referencia.usuario.id_usuario,
        rol: referencia.usuario.rol.nombre,
        nivelCarrera: referencia.usuario.nivel_carrera,
        condicionAcademica: referencia.usuario.condicion_academica,
      },
      recursos: [],
      contexto: {
        ahora,
        fechaEntrega: referencia.fecha_entrega_programada!,
        practicaInscrita: true,
        docenteRelacionado: true,
        folioDuplicado: null,
        estadoPapeleta: referencia.estado,
        identidadVerificada: huella.verificada,
      },
    };
    const resultado = this.engine.evaluarPapeleta(evaluacion);
    await this.auditoria.registrar({
      origen: 'ENTREGA_PAPELETA',
      idUsuario: idEncargado,
      idSolicitud: id,
      evaluacion: { ...evaluacion, recurso: { folio: referencia.folio, jti } },
      resultado,
    });
    if (resultado.decision === 'DENEGADO') {
      throw new UnprocessableEntityException(resultado.justificacion);
    }

    return this.dataSource.transaction(async (manager) => {
      const estados = [
        EstadoSolicitud.AUTORIZADA,
        EstadoSolicitud.EN_PREPARACION,
      ];
      // Mismo orden que la cancelación por tolerancia (solicitud y luego token)
      // para que no se bloqueen entre sí. Si algo falla, todo se revierte y el
      // token sigue vigente.
      const cambio = await manager
        .createQueryBuilder()
        .update(SolicitudPrestamo)
        .set({ estado: EstadoSolicitud.ENTREGADA, fecha_entrega_real: ahora })
        .where('id_solicitud = :id', { id })
        .andWhere('estado IN (:...estados)', { estados })
        .execute();
      if (cambio.affected !== 1) {
        throw new BadRequestException(
          'La papeleta ya fue entregada o cancelada. Posible intento de Replay Attack.',
        );
      }
      await this.tokens.consumirJti(jti, id, manager);

      const detalles = await manager.getRepository(DetallePapeleta).find({
        where: { solicitud: { id_solicitud: id } },
        relations: { material: true, asignaciones: { lote: true } },
      });
      await this.descontar(detalles, referencia.folio!, manager);

      // El plazo del préstamo es el del material que debe volver primero.
      const horas = detalles.flatMap((d) => d.horas_prestamo ?? []);
      const fechaLimite = horas.length
        ? new Date(ahora.getTime() + Math.min(...horas) * HORA_MS)
        : null;
      if (fechaLimite) {
        await manager.getRepository(Prestamo).insert({
          solicitud: { id_solicitud: id },
          fecha_entrega: ahora,
          fecha_devolucion_prevista: fechaLimite,
          fecha_devolucion_real: null,
          estado: 'ACTIVO',
        });
      }

      return {
        success: true,
        id,
        folio: referencia.folio,
        estado: EstadoSolicitud.ENTREGADA,
        jti: { valor: jti, estado: 'CONSUMED' },
        biometria: huella,
        fechaLimiteDevolucion: fechaLimite,
      };
    });
  }

  /** Registra la devolución completa y genera los adeudos que correspondan. */
  async devolver(id: string, dto: DevolverPapeletaDto) {
    return this.dataSource.transaction(async (manager) => {
      const solicitud = await manager.getRepository(SolicitudPrestamo).findOne({
        where: { id_solicitud: id, tipo: 'PAPELETA' },
        relations: { usuario: true },
      });
      if (!solicitud) throw new NotFoundException('Papeleta no encontrada.');

      const prestables = await manager.getRepository(DetallePapeleta).find({
        where: { solicitud: { id_solicitud: id }, consumible: false },
        relations: { material: true },
        order: { material: { id_material: 'ASC' } },
      });

      // Lo consumible no se devuelve; de lo demás debe declararse todo.
      const declarados = new Map(dto.articulos.map((a) => [a.idDetalle, a]));
      if (
        declarados.size !== dto.articulos.length ||
        declarados.size !== prestables.length ||
        prestables.some((d) => !declarados.has(d.id_detalle))
      ) {
        throw new BadRequestException(
          'Indica una vez la condición de cada material no consumible de la papeleta.',
        );
      }

      const cambio = await manager
        .createQueryBuilder()
        .update(Prestamo)
        .set({ estado: 'DEVUELTO', fecha_devolucion_real: new Date() })
        .where('id_solicitud = :id', { id })
        .andWhere("estado = 'ACTIVO'")
        .execute();
      if (cambio.affected !== 1) {
        throw new BadRequestException(
          'La papeleta no tiene un préstamo activo.',
        );
      }

      let adeudos = 0;
      for (const detalle of prestables) {
        const { condicion, cantidadAfectada, observaciones } = declarados.get(
          detalle.id_detalle,
        )!;
        const cantidad = Number(detalle.cantidad);
        const afectadas =
          condicion === CondicionDevolucion.BUENO
            ? 0
            : (cantidadAfectada ?? cantidad);
        if (afectadas > cantidad) {
          throw new BadRequestException(
            `Solo se prestaron ${cantidad} de ${detalle.material!.nombre}.`,
          );
        }

        await manager.getRepository(DevolucionDetalle).insert({
          detalle: { id_detalle: detalle.id_detalle },
          condicion,
          cantidad_afectada: afectadas,
          observaciones: observaciones ?? null,
        });
        // Lo afectado vuelve a estar disponible al liquidar el adeudo.
        await manager
          .getRepository(Material)
          .increment(
            { id_material: detalle.material!.id_material },
            'existencia_disponible',
            cantidad - afectadas,
          );

        if (condicion !== CondicionDevolucion.BUENO) {
          const { tipo, texto } = ADEUDO_POR_CONDICION[condicion];
          await manager.getRepository(Adeudo).insert({
            usuario: { id_usuario: solicitud.usuario.id_usuario },
            detalle: { id_detalle: detalle.id_detalle },
            tipo,
            cantidad: afectadas,
            descripcion: observaciones
              ? `${texto}: ${observaciones}`
              : `${texto}.`,
          });
          adeudos++;
        }
      }

      await manager
        .getRepository(SolicitudPrestamo)
        .update(id, { estado: EstadoSolicitud.DEVUELTA });
      return {
        success: true,
        id,
        estado: EstadoSolicitud.DEVUELTA,
        adeudosGenerados: adeudos,
      };
    });
  }

  /** El alumno limpió, reparó o repuso el material: vuelve a estar disponible. */
  async liquidarAdeudo(idAdeudo: string) {
    return this.dataSource.transaction(async (manager) => {
      const cambio = await manager
        .getRepository(Adeudo)
        .update(
          { id_adeudo: idAdeudo, estado: 'PENDIENTE' },
          { estado: 'LIQUIDADO', fecha_liquidacion: new Date() },
        );
      if (cambio.affected !== 1) {
        throw new BadRequestException(
          'El adeudo no existe o ya fue liquidado.',
        );
      }

      const adeudo = await manager.getRepository(Adeudo).findOneOrFail({
        where: { id_adeudo: idAdeudo },
        relations: { detalle: { material: true } },
      });
      await manager
        .getRepository(Material)
        .increment(
          { id_material: adeudo.detalle.material!.id_material },
          'existencia_disponible',
          adeudo.cantidad,
        );
      return { success: true, id: idAdeudo, estado: 'LIQUIDADO' };
    });
  }

  /** Convierte lo apartado en salida definitiva del almacén. */
  private async descontar(
    detalles: DetallePapeleta[],
    folio: string,
    manager: EntityManager,
  ) {
    // Materiales y luego lotes, por id: el mismo orden que al apartar.
    const consumibles = detalles
      .filter((d) => d.material?.consumible)
      .sort((a, b) =>
        a.material!.id_material < b.material!.id_material ? -1 : 1,
      );
    for (const detalle of consumibles) {
      // Lo prestado sigue siendo del almacén; lo consumible ya no.
      await manager
        .getRepository(Material)
        .decrement(
          { id_material: detalle.material!.id_material },
          'existencia_total',
          Number(detalle.cantidad),
        );
    }

    const asignaciones = detalles
      .flatMap((d) => d.asignaciones)
      .sort((a, b) => (a.lote.id < b.lote.id ? -1 : 1));
    for (const asignacion of asignaciones) {
      const lote = await manager.getRepository(Lote).findOneOrFail({
        where: { id: asignacion.lote.id },
        lock: { mode: 'pessimistic_write' },
      });
      const anterior = Number(lote.existenciaActual);
      const nueva = redondear(anterior - Number(asignacion.cantidad));
      // Un pesaje posterior a la autorización pudo reducir el lote.
      if (nueva < 0) {
        throw new BadRequestException(
          `El lote ${lote.codigo} ya no tiene la cantidad apartada.`,
        );
      }

      await manager
        .getRepository(Lote)
        .update(lote.id, { existenciaActual: nueva });
      await manager.getRepository(Movimiento).insert({
        lote: { id: lote.id },
        tipo: 'CONSUMO',
        cantidad: Number(asignacion.cantidad),
        existenciaAnterior: anterior,
        existenciaNueva: nueva,
        observaciones: `Entrega de papeleta ${folio}`,
      });
      await manager
        .getRepository(AsignacionLote)
        .update(asignacion.id_asignacion, { estado: 'ENTREGADA' });
    }
  }
}
