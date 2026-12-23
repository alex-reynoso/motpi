import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import { AuditoriaService } from '../motpi-engine/auditoria.service';
import { EngineService } from '../motpi-engine/engine.service';
import type { EvaluacionPapeleta } from '../motpi-engine/politicas/tipos';
import { TokenAuditService } from '../motpi-engine/token-audit.service';
import {
  EstadoSolicitud,
  SolicitudPrestamo,
} from '../prestamos/entities/solicitud-prestamo.entity';
import { Usuario } from '../usuarios/entities/usuarios.entity';
import { PapeletasService, RELACIONES_PAPELETA } from './papeletas.service';
import { ReservasService } from './reservas.service';
import { ToleranciaService } from './tolerancia.service';

/** Seguimiento y visto bueno del docente sobre papeletas de sus alumnos. */
@Injectable()
export class RevisionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly papeletas: PapeletasService,
    private readonly engine: EngineService,
    private readonly auditoria: AuditoriaService,
    private readonly tokens: TokenAuditService,
    private readonly reservas: ReservasService,
    private readonly tolerancia: ToleranciaService,
  ) {}

  /** Papeletas en las que un alumno lo eligió como docente. */
  async listar(idDocente: string) {
    await this.tolerancia.cancelarVencidas();

    const solicitudes = await this.dataSource
      .getRepository(SolicitudPrestamo)
      .find({
        where: {
          tipo: 'PAPELETA',
          rol_solicitante: 'ALUMNO',
          docente: { id_usuario: idDocente },
        },
        relations: RELACIONES_PAPELETA,
        order: { fecha_solicitud: 'DESC' },
      });
    const presentadas = await this.papeletas.presentar(solicitudes);

    return {
      success: true,
      total: solicitudes.length,
      papeletas: presentadas.map(({ token, ...papeleta }, i) => ({
        ...papeleta,
        // El jti es la credencial de entrega del alumno: no se comparte.
        tokenEstado: token?.estado ?? null,
        alumno: {
          nombre: `${solicitudes[i].usuario.nombre} ${solicitudes[i].usuario.apellido}`,
          numeroRegistro: solicitudes[i].usuario.matricula,
          carrera: solicitudes[i].usuario.carrera,
        },
      })),
    };
  }

  /** PENDIENTE → AUTORIZADA. Hasta aquí se emite el token de entrega. */
  aprobar(id: string, idDocente: string) {
    return this.resolver(
      id,
      idDocente,
      EstadoSolicitud.AUTORIZADA,
      null,
      async (solicitud, manager) => {
        await this.tokens.issueToken(solicitud, manager);
      },
    );
  }

  /** PENDIENTE → DENEGADA. Devuelve al inventario lo apartado. */
  rechazar(id: string, idDocente: string, motivo: string) {
    return this.resolver(
      id,
      idDocente,
      EstadoSolicitud.DENEGADA,
      motivo.trim(),
      (solicitud, manager) =>
        this.reservas.liberar(solicitud.id_solicitud, manager),
    );
  }

  private async resolver(
    id: string,
    idDocente: string,
    estado: EstadoSolicitud,
    comentario: string | null,
    efecto: (s: SolicitudPrestamo, m: EntityManager) => Promise<void>,
  ) {
    await this.tolerancia.cancelarVencidas();

    const [solicitud, docente] = await Promise.all([
      this.dataSource.getRepository(SolicitudPrestamo).findOne({
        where: { id_solicitud: id, tipo: 'PAPELETA' },
        relations: { usuario: true, docente: true },
      }),
      this.dataSource
        .getRepository(Usuario)
        .findOneOrFail({ where: { id_usuario: idDocente } }),
    ]);
    // 404 también si es de otro docente, para no revelar que existe.
    if (!solicitud || solicitud.docente?.id_usuario !== idDocente) {
      throw new NotFoundException('Papeleta no encontrada.');
    }

    const evaluacion: EvaluacionPapeleta = {
      accion: 'REVISAR_PAPELETA',
      sujeto: {
        id: idDocente,
        rol: docente.rol.nombre,
        nivelCarrera: null,
        condicionAcademica: null,
      },
      recursos: [],
      contexto: {
        ahora: new Date(),
        fechaEntrega: solicitud.fecha_entrega_programada!,
        practicaInscrita: true,
        docenteRelacionado: true,
        folioDuplicado: null,
        estadoPapeleta: solicitud.estado,
        esDocenteResponsable: true,
      },
    };
    const resultado = this.engine.evaluarPapeleta(evaluacion);
    await this.auditoria.registrar({
      origen: 'REVISION_DOCENTE',
      idUsuario: idDocente,
      idSolicitud: id,
      evaluacion: {
        ...evaluacion,
        recurso: { folio: solicitud.folio, resolucion: estado, comentario },
      },
      resultado,
    });
    if (resultado.decision === 'DENEGADO') {
      throw new UnprocessableEntityException(resultado.justificacion);
    }

    await this.dataSource.transaction(async (manager) => {
      // La condición sobre el estado impide resolver dos veces a la vez, o
      // aprobar algo que la tolerancia acaba de cancelar.
      const cambio = await manager.getRepository(SolicitudPrestamo).update(
        { id_solicitud: id, estado: EstadoSolicitud.PENDIENTE },
        {
          estado,
          fecha_revision: new Date(),
          comentario_revision: comentario,
        },
      );
      if (cambio.affected !== 1) {
        throw new ConflictException('La papeleta ya fue resuelta.');
      }
      await efecto(solicitud, manager);
    });
    return { success: true, id, folio: solicitud.folio, estado };
  }
}
