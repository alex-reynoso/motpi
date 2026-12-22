import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';

import { Inscripcion } from '../academico/entities/inscripciones.entity';
import { Practica } from '../academico/entities/practicas.entity';
import { normalizarRol } from '../auth/roles';
import {
  ANTICIPACION_MINIMA_HORAS,
  HORARIOS_PAPELETA,
  HORAS_MAXIMAS_PRESTAMO,
  TOLERANCIA_ENTREGA_MINUTOS,
} from '../motpi-engine/politicas/reglas-alumno';
import { Usuario } from '../usuarios/entities/usuarios.entity';
import { Adeudo } from './entities/adeudo.entity';
import { PapeletasService } from './papeletas.service';

/** Perfil, opciones de solicitud y adeudos del alumno autenticado. */
@Injectable()
export class AlumnoService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly papeletas: PapeletasService,
  ) {}

  async perfil(idUsuario: string) {
    const usuario = await this.dataSource
      .getRepository(Usuario)
      .findOne({ where: { id_usuario: idUsuario } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');

    const inscripciones = await this.inscripcionesActivas(idUsuario);
    const docentes = new Map(
      inscripciones
        .filter((i) => i.docente)
        .map((i) => [i.docente!.id_usuario, i.docente!]),
    );

    return {
      success: true,
      perfil: {
        id: usuario.id_usuario,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        correo: usuario.correo,
        rol: normalizarRol(usuario.rol.nombre),
        numeroRegistro: usuario.matricula,
        carrera: usuario.carrera,
        nivelCarrera: usuario.nivel_carrera,
        estado: usuario.estado,
        condicionAcademica: usuario.condicion_academica,
        biometriaRegistrada: usuario.biometria_registrada,
        docentes: [...docentes.values()].map((d) => ({
          id: d.id_usuario,
          nombre: `${d.nombre} ${d.apellido}`,
          materias: inscripciones
            .filter((i) => i.docente?.id_usuario === d.id_usuario)
            .map((i) => i.materia.nombre),
        })),
      },
      // El frontend muestra estos valores en lugar de repetirlos en su código.
      reglas: {
        horario: usuario.nivel_carrera
          ? HORARIOS_PAPELETA[usuario.nivel_carrera]
          : null,
        anticipacionHoras: ANTICIPACION_MINIMA_HORAS,
        toleranciaMinutos: TOLERANCIA_ENTREGA_MINUTOS,
        horasMaximasPrestamo: HORAS_MAXIMAS_PRESTAMO,
      },
    };
  }

  /** Prácticas que puede elegir, con el docente de su grupo. */
  async practicas(idUsuario: string) {
    const inscripciones = await this.inscripcionesActivas(idUsuario);
    const practicas = await this.dataSource.getRepository(Practica).find({
      where: {
        activa: true,
        materia: {
          id_materia: In(inscripciones.map((i) => i.materia.id_materia)),
        },
      },
      relations: { materia: true },
      order: { materia: { nombre: 'ASC' }, numero: 'ASC' },
    });

    return {
      success: true,
      practicas: practicas.map((p) => ({
        id: p.id_practica,
        numero: p.numero,
        nombre: p.nombre,
        materia: p.materia.nombre,
        docentes: inscripciones
          .filter(
            (i) => i.docente && i.materia.id_materia === p.materia.id_materia,
          )
          .map((i) => ({
            id: i.docente!.id_usuario,
            nombre: `${i.docente!.nombre} ${i.docente!.apellido}`,
          })),
      })),
    };
  }

  /**
   * Adeudos registrados más los retrasos vigentes. El retraso se calcula al
   * consultar, así desaparece en cuanto se registra la devolución.
   */
  async adeudos(idUsuario: string) {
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

  private inscripcionesActivas(idUsuario: string) {
    return this.dataSource.getRepository(Inscripcion).find({
      where: {
        usuario: { id_usuario: idUsuario },
        estado: 'ACTIVA',
        materia: { estado: true },
      },
      relations: { materia: true, docente: true },
    });
  }
}
