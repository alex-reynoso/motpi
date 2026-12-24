import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager, In, Not } from 'typeorm';

import { MINUTO_MS } from '../common/fechas';
import { Inscripcion } from '../academico/entities/inscripciones.entity';
import { Practica } from '../academico/entities/practicas.entity';
import { ROL } from '../auth/roles';
import { Material } from '../materiales/entities/material.entity';
import { AuditoriaService } from '../motpi-engine/auditoria.service';
import { EngineService } from '../motpi-engine/engine.service';
import { TOLERANCIA_ENTREGA_MINUTOS } from '../motpi-engine/politicas/reglas-alumno';
import type {
  ArticuloPapeleta,
  EvaluacionPapeleta,
} from '../motpi-engine/politicas/tipos';
import { TokenAuditService } from '../motpi-engine/token-audit.service';
import { DecisionMotpi } from '../prestamos/entities/decision-motpi.entity';
import { Prestamo } from '../prestamos/entities/prestamo.entity';
import {
  EstadoSolicitud,
  SolicitudPrestamo,
} from '../prestamos/entities/solicitud-prestamo.entity';
import { TokenAutorizacion } from '../prestamos/entities/token-autorizacion.entity';
import { Usuario } from '../usuarios/entities/usuarios.entity';
import { CatalogoService, LoteDisponible, redondear } from './catalogo.service';
import type { ArticuloPapeletaDto, CrearPapeletaDto } from './dto/papeleta.dto';
import { AsignacionLote } from './entities/asignacion-lote.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';
import { piezasPendientes } from './plazos';
import { ToleranciaService } from './tolerancia.service';

export const RELACIONES_PAPELETA = {
  usuario: true,
  docente: true,
  entrego: true,
  practica: { materia: true },
  detalles_papeleta: {
    reactivo: true,
    material: true,
    asignaciones: { lote: true },

    devoluciones: { recibio: true },
  },
} as const;

/** Estado de cada pieza retornable, a partir de la entrega. */
function seguimiento(s: SolicitudPrestamo, d: DetallePapeleta) {
  const pendiente =
    s.fecha_entrega_real && !d.consumible ? piezasPendientes(d) : 0;
  return {
    pendiente,
    estados: [
      ...d.devoluciones.map((v) => ({
        estado: v.condicion,
        cantidad: v.cantidad,
        observaciones: v.observaciones,
        fecha: v.fecha,
        recibio: v.recibio ? `${v.recibio.nombre} ${v.recibio.apellido}` : null,
      })),
      ...(pendiente > 0
        ? [
            {
              estado: 'PENDIENTE',
              cantidad: pendiente,
              observaciones: null,
              fecha: null,
              recibio: null,
            },
          ]
        : []),
    ],
  };
}

/** Envío y consulta de papeletas propias, de alumno o de docente. */
@Injectable()
export class PapeletasService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly catalogo: CatalogoService,
    private readonly engine: EngineService,
    private readonly auditoria: AuditoriaService,
    private readonly tokens: TokenAuditService,
    private readonly tolerancia: ToleranciaService,
  ) {}

  /** Evalúa sin guardar la papeleta. La evaluación sí queda auditada. */
  async validar(dto: CrearPapeletaDto, idUsuario: string) {
    await this.tolerancia.cancelarVencidas();

    const { evaluacion } = await this.prepararEvaluacion(
      dto,
      idUsuario,
      this.dataSource.manager,
      false,
    );
    const resultado = this.engine.evaluarPapeleta(evaluacion);

    await this.auditoria.registrar({
      origen: 'VALIDACION_PREVIA',
      idUsuario,
      evaluacion: { ...evaluacion, recurso: evaluacion.recursos },
      resultado,
    });
    return { success: true, ...resultado };
  }

  /**
   * Evalúa y registra la papeleta. También se guardan las denegadas, para que
   * el alumno y la institución conserven el motivo.
   */
  async crear(dto: CrearPapeletaDto, idUsuario: string) {
    // Libera antes lo que ya venció: podría ser justo el material solicitado.
    await this.tolerancia.cancelarVencidas();

    const id = await this.dataSource.transaction(async (manager) => {
      // Bloquear al solicitante pone en fila sus envíos: un doble clic no puede
      // evaluar dos veces "sin duplicados".
      await manager.getRepository(Usuario).findOne({
        where: { id_usuario: idUsuario },
        loadEagerRelations: false,
        lock: { mode: 'pessimistic_write' },
      });

      const datos = await this.prepararEvaluacion(
        dto,
        idUsuario,
        manager,
        true,
      );
      const { evaluacion, usuario, practica, docente, fechaEntrega } = datos;

      // Sin práctica o docente reales no hay papeleta que registrar.
      if (!practica || !docente) {
        throw new NotFoundException('La práctica o el docente no existen.');
      }

      const resultado = this.engine.evaluarPapeleta(evaluacion);
      const permitida = resultado.decision === 'PERMITIDO';
      const esDocente = usuario.rol.nombre === ROL.DOCENTE;
      // El visto bueno se pide solo al alumno, y solo si la práctica lo exige.
      const estado = !permitida
        ? EstadoSolicitud.DENEGADA
        : practica.requiere_visto_bueno && !esDocente
          ? EstadoSolicitud.PENDIENTE
          : EstadoSolicitud.AUTORIZADA;

      const [{ folio }]: { folio: string }[] = await manager.query(
        `SELECT 'PAP-' || lpad(nextval('papeletas_folio_seq')::text, 6, '0') AS folio`,
      );

      const repo = manager.getRepository(SolicitudPrestamo);
      const solicitud = await repo.save(
        repo.create({
          usuario,
          practica,
          docente,
          tipo: 'PAPELETA',
          folio,
          estado,
          rol_solicitante: esDocente ? 'DOCENTE' : 'ALUMNO',
          entrega_inmediata: evaluacion.recursos.every(
            (r) => r.entregaInmediata,
          ),
          fecha_entrega_programada: fechaEntrega,
          fecha_limite_tolerancia: new Date(
            fechaEntrega.getTime() + TOLERANCIA_ENTREGA_MINUTOS * MINUTO_MS,
          ),
        }),
      );

      const detalles = await this.guardarDetalles(
        solicitud,
        dto,
        datos,
        manager,
      );

      await manager.getRepository(DecisionMotpi).save({
        solicitud,
        decision: resultado.decision,
        justificacion: resultado.justificacion,
      });
      await this.auditoria.registrar(
        {
          origen: 'ENVIO_PAPELETA',
          idUsuario,
          idSolicitud: solicitud.id_solicitud,
          evaluacion: { ...evaluacion, recurso: evaluacion.recursos },
          resultado,
        },
        manager,
      );

      if (permitida) {
        await this.apartar(detalles, datos.lotes, manager);
      }
      // Sin visto bueno no hay token: no podría entregarse por error.
      if (estado === EstadoSolicitud.AUTORIZADA) {
        await this.tokens.issueToken(solicitud, manager);
      }

      return solicitud.id_solicitud;
    });

    return this.obtener(id, idUsuario);
  }

  /**
   * Intento de cambiar una papeleta enviada. El motor siempre lo deniega; el
   * endpoint existe para dar la justificación y dejar constancia del intento.
   */
  async modificar(
    id: string,
    articulos: ArticuloPapeletaDto[],
    idUsuario: string,
  ): Promise<never> {
    const solicitud = await this.buscarPropia(id, idUsuario);

    const evaluacion: EvaluacionPapeleta = {
      accion: 'MODIFICAR_PAPELETA',
      sujeto: this.sujeto(solicitud.usuario),
      recursos: [],
      contexto: {
        ahora: new Date(),
        fechaEntrega: solicitud.fecha_entrega_programada!,
        practicaInscrita: true,
        docenteRelacionado: true,
        folioDuplicado: null,
        estadoPapeleta: solicitud.estado,
      },
    };
    const resultado = this.engine.evaluarPapeleta(evaluacion);

    await this.auditoria.registrar({
      origen: 'MODIFICACION_PAPELETA',
      idUsuario,
      idSolicitud: id,
      evaluacion: { ...evaluacion, recurso: articulos },
      resultado,
    });
    throw new UnprocessableEntityException(resultado.justificacion);
  }

  async listar(idUsuario: string) {
    await this.tolerancia.cancelarVencidas();

    const solicitudes = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .find({
        where: { tipo: 'PAPELETA', usuario: { id_usuario: idUsuario } },
        relations: RELACIONES_PAPELETA,
        order: { fecha_solicitud: 'DESC' },
      });
    const papeletas = await this.presentar(solicitudes);
    return { success: true, total: papeletas.length, papeletas };
  }

  async obtener(id: string, idUsuario: string) {
    const solicitud = await this.buscarPropia(id, idUsuario);
    const [papeleta] = await this.presentar([solicitud]);
    return { success: true, papeleta };
  }

  /** Datos del comprobante imprimible. Es una constancia: no autoriza por sí solo. */
  async comprobante(id: string, idUsuario: string) {
    await this.tolerancia.cancelarVencidas();

    const solicitud = await this.buscarPropia(id, idUsuario);
    const [papeleta] = await this.presentar([solicitud]);
    if (!papeleta.token) {
      throw new BadRequestException(
        'Solo las papeletas autorizadas tienen comprobante.',
      );
    }

    return {
      success: true,
      papeleta,
      solicitante: {
        rol: solicitud.rol_solicitante,
        nombre: `${solicitud.usuario.nombre} ${solicitud.usuario.apellido}`,
        numeroRegistro: solicitud.usuario.matricula,
        carrera: solicitud.usuario.carrera,
      },

      fechaEmision: new Date(),
    };
  }

  /** Reúne Sujeto + Recurso + Acción + Contexto para el motor. */
  private async prepararEvaluacion(
    dto: CrearPapeletaDto,
    idUsuario: string,
    manager: EntityManager,
    bloquear: boolean,
  ) {
    const ids = (tipo: ArticuloPapeletaDto['tipo']) =>
      dto.articulos.filter((a) => a.tipo === tipo).map((a) => a.id);
    const idsPedidos = {
      reactivos: ids('REACTIVO'),
      materiales: ids('MATERIAL'),
    };

    if (new Set(dto.articulos.map((a) => a.id)).size !== dto.articulos.length) {
      throw new BadRequestException('Hay artículos repetidos en la papeleta.');
    }
    if (
      dto.articulos.some(
        (a) => a.tipo === 'MATERIAL' && !Number.isInteger(a.cantidad),
      )
    ) {
      throw new BadRequestException(
        'Los materiales se piden en piezas enteras.',
      );
    }

    const usuario = await manager
      .getRepository(Usuario)
      .findOne({ where: { id_usuario: idUsuario } });
    if (!usuario || usuario.estado !== 'ACTIVO') {
      throw new BadRequestException('El usuario no está activo.');
    }

    const fechaEntrega = new Date(dto.fechaEntrega);
    // El docente es responsable de su propia papeleta.
    const idDocente =
      usuario.rol.nombre === ROL.DOCENTE ? idUsuario : dto.idDocente;
    if (!idDocente) {
      throw new BadRequestException('Indica al docente de la práctica.');
    }
    const { reactivos, materiales } = await this.catalogo.cargarArticulos(
      idsPedidos,
      manager,
      bloquear,
    );
    const lotes = await this.catalogo.lotesDisponibles(
      reactivos,
      fechaEntrega,
      manager,
      bloquear,
    );

    const practica = await manager.getRepository(Practica).findOne({
      where: { id_practica: dto.idPractica, activa: true },
      relations: { materia: true },
    });
    const docente = await manager
      .getRepository(Usuario)
      .findOne({ where: { id_usuario: idDocente } });

    const inscripciones = practica
      ? await manager.getRepository(Inscripcion).find({
          where: {
            usuario: { id_usuario: idUsuario },
            materia: { id_materia: practica.materia.id_materia, estado: true },
            estado: 'ACTIVA',
          },
          relations: { docente: true },
        })
      : [];

    const esDocente = usuario.rol.nombre === ROL.DOCENTE;
    const practicaImpartida =
      esDocente && practica
        ? await manager.getRepository(Inscripcion).existsBy({
            docente: { id_usuario: idUsuario },
            materia: { id_materia: practica.materia.id_materia, estado: true },
            estado: 'ACTIVA',
          })
        : false;

    const duplicada = await manager.getRepository(SolicitudPrestamo).findOne({
      where: {
        tipo: 'PAPELETA',
        usuario: { id_usuario: idUsuario },
        practica: { id_practica: dto.idPractica },
        // El docente puede repetir la práctica con otro grupo, a otra hora.
        ...(esDocente ? { fecha_entrega_programada: fechaEntrega } : {}),
        // Una papeleta denegada o cancelada sí puede volver a solicitarse.
        estado: Not(
          In([
            EstadoSolicitud.DENEGADA,
            EstadoSolicitud.CANCELADA,
            EstadoSolicitud.CANCELADA_TOLERANCIA,
          ]),
        ),
      },
    });

    const cantidad = (id: string) =>
      dto.articulos.find((a) => a.id === id)!.cantidad;
    const recursos: ArticuloPapeleta[] = [
      ...reactivos.map((r) => ({
        id: r.id,
        tipo: 'REACTIVO' as const,
        nombre: r.nombre,
        unidad: r.unidadMedida,
        cantidadSolicitada: cantidad(r.id),
        cantidadDisponible: redondear(
          (lotes.get(r.id) ?? []).reduce((n, l) => n + l.libre, 0),
        ),
        soloDocente: r.soloDocente,
        entregaInmediata: r.entregaInmediata,
      })),
      ...materiales.map((m) => ({
        id: m.id_material,
        tipo: 'MATERIAL' as const,
        nombre: m.nombre,
        unidad: 'PIEZAS',
        cantidadSolicitada: cantidad(m.id_material),
        cantidadDisponible: m.existencia_disponible,
        soloDocente: m.solo_docente,
        entregaInmediata: m.entrega_inmediata,
      })),
    ];

    const evaluacion: EvaluacionPapeleta = {
      accion: 'SOLICITAR_PAPELETA',
      sujeto: this.sujeto(usuario),
      recursos,
      contexto: {
        ahora: new Date(),
        fechaEntrega,
        practicaInscrita: inscripciones.length > 0,
        docenteRelacionado: inscripciones.some(
          (i) => i.docente?.id_usuario === idDocente,
        ),
        folioDuplicado: duplicada?.folio ?? null,
        ...(esDocente ? { practicaImpartida } : {}),
        estadoPapeleta: null,
      },
    };

    return {
      evaluacion,
      usuario,
      practica,
      docente,
      fechaEntrega,
      reactivos,
      materiales,
      lotes,
    };
  }

  private guardarDetalles(
    solicitud: SolicitudPrestamo,
    dto: CrearPapeletaDto,
    datos: Awaited<ReturnType<PapeletasService['prepararEvaluacion']>>,
    manager: EntityManager,
  ): Promise<DetallePapeleta[]> {
    const repo = manager.getRepository(DetallePapeleta);
    return repo.save(
      dto.articulos.map(({ id, tipo, cantidad }) => {
        if (tipo === 'REACTIVO') {
          const reactivo = datos.reactivos.find((r) => r.id === id)!;
          return repo.create({
            solicitud,
            reactivo,
            cantidad,
            unidad: reactivo.unidadMedida,
            consumible: true,
          });
        }
        const material = datos.materiales.find((m) => m.id_material === id)!;
        return repo.create({
          solicitud,
          material,
          cantidad,
          unidad: 'PIEZAS',
          consumible: material.consumible,
          horas_prestamo: material.consumible
            ? null
            : material.horas_maximas_prestamo,
        });
      }),
    );
  }

  /** Aparta existencias; un reactivo puede repartirse entre varios lotes. */
  private async apartar(
    detalles: DetallePapeleta[],
    lotes: Map<string, LoteDisponible[]>,
    manager: EntityManager,
  ) {
    for (const detalle of detalles) {
      if (detalle.material) {
        await manager
          .getRepository(Material)
          .decrement(
            { id_material: detalle.material.id_material },
            'existencia_disponible',
            detalle.cantidad,
          );
        continue;
      }

      // Los lotes ya vienen en orden FEFO/FIFO.
      let pendiente = detalle.cantidad;
      for (const { lote, libre } of lotes.get(detalle.reactivo!.id) ?? []) {
        if (pendiente <= 0) break;
        const cantidad = Math.min(libre, pendiente);
        await manager
          .getRepository(AsignacionLote)
          .insert({ detalle, lote, cantidad, estado: 'RESERVADA' });
        pendiente = redondear(pendiente - cantidad);
      }
    }
  }

  private sujeto(usuario: Usuario): EvaluacionPapeleta['sujeto'] {
    return {
      id: usuario.id_usuario,
      rol: usuario.rol.nombre,
      nivelCarrera: usuario.nivel_carrera,
      condicionAcademica: usuario.condicion_academica,
    };
  }

  /** Responde 404 también si es de otro alumno, para no revelar que existe. */
  private async buscarPropia(id: string, idUsuario: string) {
    const solicitud = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .findOne({
        where: {
          id_solicitud: id,
          tipo: 'PAPELETA',
          usuario: { id_usuario: idUsuario },
        },
        relations: RELACIONES_PAPELETA,
      });
    if (!solicitud) throw new NotFoundException('Papeleta no encontrada.');
    return solicitud;
  }

  /** Convierte entidades al formato común que consumen los portales. */
  async presentar(solicitudes: SolicitudPrestamo[]) {
    const filtro = {
      where: {
        solicitud: { id_solicitud: In(solicitudes.map((s) => s.id_solicitud)) },
      },
      relations: { solicitud: true },
    } as const;
    const [decisiones, tokens, prestamos] = await Promise.all([
      this.dataSource.getRepository(DecisionMotpi).find(filtro),
      this.dataSource.getRepository(TokenAutorizacion).find(filtro),
      this.dataSource.getRepository(Prestamo).find(filtro),
    ]);
    const ahora = Date.now();

    return solicitudes.map((s) => {
      const propia = (x: { solicitud: SolicitudPrestamo }) =>
        x.solicitud.id_solicitud === s.id_solicitud;
      const decision = decisiones.find(propia);
      const token = tokens.find(propia);
      const prestamo = prestamos.find(propia);

      return {
        id: s.id_solicitud,
        folio: s.folio!,
        estado: s.estado as EstadoSolicitud,
        fechaSolicitud: s.fecha_solicitud,
        fechaEntrega: s.fecha_entrega_programada!,
        fechaLimiteTolerancia: s.fecha_limite_tolerancia!,
        fechaEntregaReal: s.fecha_entrega_real,
        entrego: s.entrego ? `${s.entrego.nombre} ${s.entrego.apellido}` : null,
        fechaCancelacion: s.fecha_cancelacion,
        motivoCancelacion: s.motivo_cancelacion,
        fechaRevision: s.fecha_revision,
        comentarioRevision: s.comentario_revision,
        entregaInmediata: s.entrega_inmediata,
        practica: {
          id: s.practica!.id_practica,
          numero: s.practica!.numero,
          nombre: s.practica!.nombre,
          materia: s.practica!.materia.nombre,
        },
        docente: `${s.docente!.nombre} ${s.docente!.apellido}`,
        decision: decision
          ? {
              resultado: decision.decision,
              justificacion: decision.justificacion,
            }
          : null,
        token: token ? { jti: token.jti, estado: token.estado } : null,
        prestamo: prestamo
          ? {
              id: prestamo.id_prestamo,
              estado: prestamo.estado,
              fechaEntrega: prestamo.fecha_entrega,
              fechaLimite: prestamo.fecha_devolucion_prevista,
              fechaDevolucion: prestamo.fecha_devolucion_real,
              vencido:
                prestamo.estado === 'ACTIVO' &&
                prestamo.fecha_devolucion_prevista.getTime() < ahora,
            }
          : null,
        articulos: s.detalles_papeleta.map((d) => ({
          id: d.id_detalle,
          tipo: d.reactivo ? 'REACTIVO' : 'MATERIAL',
          nombre: (d.reactivo ?? d.material)!.nombre,
          cantidad: Number(d.cantidad),
          unidad: d.unidad,
          consumible: d.consumible,
          // Cada material tiene su plazo; el préstamo guarda el más corto.
          fechaLimiteDevolucion: d.fecha_limite_devolucion,
          lotes: d.asignaciones.map((a) => ({
            codigo: a.lote.codigo,
            fechaCaducidad: a.lote.fechaCaducidad,
            cantidad: Number(a.cantidad),
          })),
          ...seguimiento(s, d),
        })),
      };
    });
  }

  /** Vista para terceros: agrega a la persona y omite el `jti`. */
  async presentarConPersona(solicitudes: SolicitudPrestamo[]) {
    const papeletas = await this.presentar(solicitudes);
    return papeletas.map(({ token, ...papeleta }, i) => {
      const { usuario: u, rol_solicitante } = solicitudes[i];
      return {
        ...papeleta,
        tokenEstado: token?.estado ?? null,
        persona: {
          id: u.id_usuario,
          nombre: `${u.nombre} ${u.apellido}`,
          numeroRegistro: u.matricula,
          carrera: u.carrera,
          rol: rol_solicitante,
          biometriaRegistrada: u.biometria_registrada,
        },
      };
    });
  }
}
