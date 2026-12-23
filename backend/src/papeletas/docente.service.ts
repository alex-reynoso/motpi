import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, In } from 'typeorm';

import { Inscripcion } from '../academico/entities/inscripciones.entity';
import { Practica } from '../academico/entities/practicas.entity';
import { ROL } from '../auth/roles';
import {
  ANTICIPACION_MINIMA_HORAS,
  HORAS_MAXIMAS_PRESTAMO,
  TOLERANCIA_ENTREGA_MINUTOS,
} from '../motpi-engine/politicas/reglas-alumno';
import { SolicitudPrestamo } from '../prestamos/entities/solicitud-prestamo.entity';
import { Usuario } from '../usuarios/entities/usuarios.entity';
import type { CrearPracticaDto, EditarPracticaDto } from './dto/docente.dto';
import { Adeudo } from './entities/adeudo.entity';

/** Perfil, grupos y prácticas del docente autenticado. */
@Injectable()
export class DocenteService {
  constructor(private readonly dataSource: DataSource) {}

  async perfil(idDocente: string) {
    const usuario = await this.dataSource
      .getRepository(Usuario)
      .findOne({ where: { id_usuario: idDocente } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');

    const inscripciones = await this.inscripciones(idDocente);
    const materias = new Map(
      inscripciones.map((i) => [i.materia.id_materia, i.materia]),
    );

    return {
      success: true,
      perfil: {
        id: usuario.id_usuario,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        correo: usuario.correo,
        rol: ROL.DOCENTE,
        numeroRegistro: usuario.matricula,
        estado: usuario.estado,
        biometriaRegistrada: usuario.biometria_registrada,
        materias: [...materias.values()].map((m) => ({
          id: m.id_materia,
          nombre: m.nombre,
          clave: m.clave,
          alumnos: inscripciones.filter(
            (i) => i.materia.id_materia === m.id_materia,
          ).length,
        })),
      },
      reglas: {
        // El horario por carrera es solo para alumnos.
        horario: null,
        anticipacionHoras: ANTICIPACION_MINIMA_HORAS,
        toleranciaMinutos: TOLERANCIA_ENTREGA_MINUTOS,
        horasMaximasPrestamo: HORAS_MAXIMAS_PRESTAMO,
      },
    };
  }

  /** Alumnos de sus grupos, con lo que deben o tienen prestado. */
  async grupos(idDocente: string) {
    const inscripciones = await this.inscripciones(idDocente);
    const ids = [...new Set(inscripciones.map((i) => i.usuario.id_usuario))];

    const [adeudos, prestamos] = ids.length
      ? await Promise.all([
          this.dataSource
            .getRepository(Adeudo)
            .createQueryBuilder('a')
            .select('a.id_usuario', 'id')
            .addSelect('COUNT(*)', 'total')
            .where("a.estado = 'PENDIENTE' AND a.id_usuario IN (:...ids)", {
              ids,
            })
            .groupBy('a.id_usuario')
            .getRawMany<{ id: string; total: string }>(),
          this.dataSource
            .getRepository(SolicitudPrestamo)
            .createQueryBuilder('s')
            .innerJoin('prestamos', 'p', 'p.id_solicitud = s.id_solicitud')
            .select('s.id_usuario', 'id')
            .addSelect('COUNT(*)', 'total')
            .addSelect(
              'COUNT(*) FILTER (WHERE p.fecha_devolucion_prevista < :ahora)',
              'vencidos',
            )
            .where(
              "p.estado = 'ACTIVO' AND s.tipo = 'PAPELETA' AND s.id_usuario IN (:...ids)",
              { ids, ahora: new Date() },
            )
            .groupBy('s.id_usuario')
            .getRawMany<{ id: string; total: string; vencidos: string }>(),
        ])
      : [[], []];

    return {
      success: true,
      grupos: [
        ...new Map(
          inscripciones.map((i) => [
            `${i.materia.id_materia}|${i.periodo}`,
            { materia: i.materia, periodo: i.periodo },
          ]),
        ).values(),
      ].map(({ materia, periodo }) => ({
        idMateria: materia.id_materia,
        materia: materia.nombre,
        clave: materia.clave,
        periodo,
        alumnos: inscripciones
          .filter(
            (i) =>
              i.materia.id_materia === materia.id_materia &&
              i.periodo === periodo,
          )
          .map(({ usuario: u }) => {
            const prestamo = prestamos.find((p) => p.id === u.id_usuario);
            return {
              id: u.id_usuario,
              nombre: `${u.nombre} ${u.apellido}`,
              numeroRegistro: u.matricula,
              carrera: u.carrera,
              prestamosVigentes: Number(prestamo?.total ?? 0),
              prestamosVencidos: Number(prestamo?.vencidos ?? 0),
              adeudosPendientes: Number(
                adeudos.find((a) => a.id === u.id_usuario)?.total ?? 0,
              ),
            };
          }),
      })),
    };
  }

  /** Prácticas de sus materias. Las inactivas solo interesan al administrarlas. */
  async practicas(idDocente: string) {
    const materias = await this.idsMaterias(idDocente);
    const practicas = await this.dataSource.getRepository(Practica).find({
      where: { materia: { id_materia: In(materias) } },
      relations: { materia: true },
      order: { materia: { nombre: 'ASC' }, numero: 'ASC' },
    });
    return {
      success: true,
      practicas: practicas.map((p) => this.presentar(p)),
    };
  }

  async crearPractica(dto: CrearPracticaDto, idDocente: string) {
    await this.exigirMateria(dto.idMateria, idDocente);
    await this.exigirNumeroLibre(dto.idMateria, dto.numero);

    const repo = this.dataSource.getRepository(Practica);
    const { id_practica } = await repo.save(
      repo.create({
        materia: { id_materia: dto.idMateria },
        numero: dto.numero,
        nombre: dto.nombre.trim(),
        descripcion: dto.descripcion?.trim() || null,
        requiere_visto_bueno: dto.requiereVistoBueno ?? false,
      }),
    );
    return this.obtenerPractica(id_practica);
  }

  /** Se desactivan en lugar de borrarse: hay papeletas que las citan. */
  async editarPractica(id: string, dto: EditarPracticaDto, idDocente: string) {
    const practica = await this.dataSource
      .getRepository(Practica)
      .findOne({ where: { id_practica: id }, relations: { materia: true } });
    if (!practica) throw new NotFoundException('Práctica no encontrada.');

    await this.exigirMateria(practica.materia.id_materia, idDocente);
    if (dto.numero !== undefined && dto.numero !== practica.numero) {
      await this.exigirNumeroLibre(practica.materia.id_materia, dto.numero);
    }

    await this.dataSource.getRepository(Practica).save({
      ...practica,
      numero: dto.numero ?? practica.numero,
      nombre: dto.nombre?.trim() ?? practica.nombre,
      descripcion:
        dto.descripcion === undefined
          ? practica.descripcion
          : dto.descripcion.trim() || null,
      requiere_visto_bueno:
        dto.requiereVistoBueno ?? practica.requiere_visto_bueno,
      activa: dto.activa ?? practica.activa,
    });
    return this.obtenerPractica(id);
  }

  private async obtenerPractica(id: string) {
    const practica = await this.dataSource
      .getRepository(Practica)
      .findOneOrFail({
        where: { id_practica: id },
        relations: { materia: true },
      });
    return { success: true, practica: this.presentar(practica) };
  }

  private presentar(p: Practica) {
    return {
      id: p.id_practica,
      numero: p.numero,
      nombre: p.nombre,
      descripcion: p.descripcion,
      materia: p.materia.nombre,
      idMateria: p.materia.id_materia,
      activa: p.activa,
      requiereVistoBueno: p.requiere_visto_bueno,
    };
  }

  /** Un docente imparte una materia si tiene al menos un alumno inscrito. */
  private async idsMaterias(idDocente: string): Promise<number[]> {
    const inscripciones = await this.inscripciones(idDocente);
    return [...new Set(inscripciones.map((i) => i.materia.id_materia))];
  }

  private async exigirMateria(idMateria: number, idDocente: string) {
    if (!(await this.idsMaterias(idDocente)).includes(idMateria)) {
      throw new ForbiddenException(
        'Solo puedes administrar prácticas de las materias que impartes.',
      );
    }
  }

  private async exigirNumeroLibre(idMateria: number, numero: number) {
    const ocupado = await this.dataSource
      .getRepository(Practica)
      .existsBy({ materia: { id_materia: idMateria }, numero });
    if (ocupado) {
      throw new ConflictException(
        `La materia ya tiene una práctica número ${numero}.`,
      );
    }
  }

  private inscripciones(idDocente: string) {
    return this.dataSource.getRepository(Inscripcion).find({
      where: {
        docente: { id_usuario: idDocente },
        estado: 'ACTIVA',
        materia: { estado: true },
      },
      relations: { materia: true, usuario: true },
      order: {
        materia: { nombre: 'ASC' },
        usuario: { apellido: 'ASC', nombre: 'ASC' },
      },
    });
  }
}
