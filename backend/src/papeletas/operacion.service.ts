import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';

import type { SessionPayload } from '../auth/guards/jwt-auth.guard';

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
import { Usuario } from '../usuarios/entities/usuarios.entity';
import { redondear } from './catalogo.service';
import type { EntregarPapeletaDto } from './dto/papeleta.dto';
import { AsignacionLote } from './entities/asignacion-lote.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';
import { VerificacionBiometrica } from './entities/verificacion-biometrica.entity';
import { CONTEXTO_ALMACEN, sujetoAlmacen } from './evaluacion-almacen';
import { LectorHuella } from './lector-huella';
import { PapeletasService, RELACIONES_PAPELETA } from './papeletas.service';
import { ToleranciaService } from './tolerancia.service';

const ENTREGABLES = [
  EstadoSolicitud.AUTORIZADA,
  EstadoSolicitud.EN_PREPARACION,
];

/** Preparación y entrega de papeletas en el almacén. */
@Injectable()
export class OperacionPapeletasService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: EngineService,
    private readonly auditoria: AuditoriaService,
    private readonly tokens: TokenAuditService,
    private readonly tolerancia: ToleranciaService,
    private readonly lectorHuella: LectorHuella,
    private readonly papeletas: PapeletasService,
  ) {}

  /** Papeletas que esperan entrega, por hora programada. */
  async porEntregar() {
    await this.tolerancia.cancelarVencidas();

    const solicitudes = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .find({
        where: { tipo: 'PAPELETA', estado: In(ENTREGABLES) },
        relations: RELACIONES_PAPELETA,
        order: { fecha_entrega_programada: 'ASC' },
      });
    return {
      success: true,
      papeletas: await this.papeletas.presentarConPersona(solicitudes),
    };
  }

  /**
   * Muestra a quién y qué se entregará, sin consumir el token. El encargado
   * compara a la persona con estos datos antes de confirmar.
   */
  async verificar(token: string) {
    await this.tolerancia.cancelarVencidas();

    const { estado, solicitud } = await this.tokens.verificar(token);
    if (solicitud.tipo !== 'PAPELETA') {
      throw new BadRequestException('El token no corresponde a una papeleta.');
    }
    if (estado !== 'ISSUED') {
      throw new ConflictException(
        estado === 'CONSUMED'
          ? `El comprobante de ${solicitud.folio} ya se usó en una entrega.`
          : `El comprobante de ${solicitud.folio} fue anulado: la papeleta se canceló.`,
      );
    }
    const completa = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .findOneOrFail({
        where: { id_solicitud: solicitud.id_solicitud },
        relations: RELACIONES_PAPELETA,
      });
    const [papeleta] = await this.papeletas.presentarConPersona([completa]);
    return { success: true, papeleta };
  }

  /** Da de alta la huella de quien aún no la tiene, para poder entregarle. */
  async registrarHuella(idUsuario: string, idEncargado: string) {
    const usuario = await this.dataSource
      .getRepository(Usuario)
      .findOne({ where: { id_usuario: idUsuario } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    // Reemplazar una huella permitiría suplantar a su dueño.
    if (usuario.biometria_registrada) {
      throw new ConflictException('La persona ya tiene huella registrada.');
    }

    const huella = await this.lectorHuella.registrar(usuario);
    if (!huella.verificada) {
      throw new UnprocessableEntityException(huella.detalle);
    }
    await this.dataSource
      .getRepository(Usuario)
      .update(idUsuario, { biometria_registrada: true });
    await this.auditoria.registrar({
      origen: 'REGISTRO_HUELLA',
      idUsuario: idEncargado,
      evaluacion: {
        sujeto: { id: idEncargado },
        accion: 'REGISTRAR_HUELLA',
        recurso: { idUsuario, matricula: usuario.matricula },
        contexto: { ahora: new Date(), simulada: huella.simulada },
      },
      resultado: { decision: 'PERMITIDO', justificacion: huella.detalle },
    });
    return { success: true, id: idUsuario, simulada: huella.simulada };
  }

  /** AUTORIZADA → EN_PREPARACION: el material pasa a la charola. */
  async preparar(id: string, encargado: SessionPayload) {
    await this.tolerancia.cancelarVencidas();

    const solicitud = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .findOne({ where: { id_solicitud: id, tipo: 'PAPELETA' } });
    if (!solicitud) throw new NotFoundException('Papeleta no encontrada.');

    const evaluacion: EvaluacionPapeleta = {
      accion: 'PREPARAR_PAPELETA',
      sujeto: sujetoAlmacen(encargado),
      recursos: [],
      contexto: {
        ...CONTEXTO_ALMACEN,
        ahora: new Date(),
        fechaEntrega: solicitud.fecha_entrega_programada!,
        estadoPapeleta: solicitud.estado,
      },
    };
    const resultado = this.engine.evaluarPapeleta(evaluacion);
    await this.auditoria.registrar({
      origen: 'PREPARACION_PAPELETA',
      idUsuario: encargado.sub,
      idSolicitud: id,
      evaluacion: { ...evaluacion, recurso: { folio: solicitud.folio } },
      resultado,
    });
    if (resultado.decision === 'DENEGADO') {
      throw new UnprocessableEntityException(resultado.justificacion);
    }

    const cambio = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .update(
        { id_solicitud: id, estado: EstadoSolicitud.AUTORIZADA },
        { estado: EstadoSolicitud.EN_PREPARACION },
      );
    if (cambio.affected !== 1) {
      throw new ConflictException('La papeleta ya cambió de estado.');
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
      // Mismo orden que la cancelación por tolerancia (solicitud y luego token)
      // para que no se bloqueen entre sí. Si algo falla, todo se revierte y el
      // token sigue vigente.
      const cambio = await manager
        .createQueryBuilder()
        .update(SolicitudPrestamo)
        .set({ estado: EstadoSolicitud.ENTREGADA, fecha_entrega_real: ahora })
        .where('id_solicitud = :id', { id })
        .andWhere('estado IN (:...estados)', { estados: ENTREGABLES })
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
