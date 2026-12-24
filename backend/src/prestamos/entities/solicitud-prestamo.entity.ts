import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Check,
  Index,
} from 'typeorm';

import { Practica } from '../../academico/entities/practicas.entity';
import { DetallePapeleta } from '../../papeletas/entities/detalle-papeleta.entity';
import { Usuario } from '../../usuarios/entities/usuarios.entity';

/** Ciclo de vida de una papeleta. El flujo de equipos usa los tres primeros. */
export enum EstadoSolicitud {
  PENDIENTE = 'PENDIENTE',
  AUTORIZADA = 'AUTORIZADA',
  DENEGADA = 'DENEGADA',
  EN_PREPARACION = 'EN_PREPARACION',
  ENTREGADA = 'ENTREGADA',
  DEVUELTA = 'DEVUELTA',
  CANCELADA = 'CANCELADA',
  CANCELADA_TOLERANCIA = 'CANCELADA_TOLERANCIA',
}

@Entity('solicitudes_prestamo')
@Check('CHK_solicitud_tipo', `"tipo" IN ('EQUIPO', 'PAPELETA')`)
@Check(
  'CHK_papeleta_completa',
  `"tipo" = 'EQUIPO' OR ("folio" IS NOT NULL AND "id_practica" IS NOT NULL AND "id_docente" IS NOT NULL AND "fecha_entrega_programada" IS NOT NULL AND "fecha_limite_tolerancia" IS NOT NULL)`,
)
@Check(
  'CHK_solicitud_rol_solicitante',
  `"rol_solicitante" IN ('ALUMNO', 'DOCENTE')`,
)
@Index('UQ_papeleta_alumno_por_practica', ['usuario', 'practica'], {
  unique: true,
  where: `"tipo" = 'PAPELETA' AND "rol_solicitante" = 'ALUMNO' AND "estado" NOT IN ('DENEGADA', 'CANCELADA', 'CANCELADA_TOLERANCIA')`,
})
@Index(
  'UQ_papeleta_docente_por_entrega',
  ['usuario', 'practica', 'fecha_entrega_programada'],
  {
    unique: true,
    where: `"tipo" = 'PAPELETA' AND "rol_solicitante" = 'DOCENTE' AND "estado" NOT IN ('DENEGADA', 'CANCELADA', 'CANCELADA_TOLERANCIA')`,
  },
)
@Index('IDX_papeleta_por_recoger', ['fecha_limite_tolerancia'], {
  where: `"tipo" = 'PAPELETA' AND "estado" IN ('PENDIENTE', 'AUTORIZADA', 'EN_PREPARACION')`,
})
@Index('IDX_papeleta_docente', ['docente', 'estado'])
export class SolicitudPrestamo {
  @PrimaryGeneratedColumn('uuid', { name: 'id_solicitud' })
  id_solicitud: string;

  @CreateDateColumn({
    name: 'fecha_solicitud',
    type: 'timestamptz',
  })
  fecha_solicitud: Date;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'PENDIENTE',
  })
  estado: string;

  @ManyToOne(() => Usuario, { nullable: false })
  @JoinColumn({
    name: 'id_usuario',
    foreignKeyConstraintName: 'FK_solicitud_usuario',
  })
  usuario: Usuario;

  // --- Campos propios de la papeleta (tipo = 'PAPELETA') ---

  @Column({ type: 'varchar', length: 15, default: 'EQUIPO' })
  tipo: 'EQUIPO' | 'PAPELETA';

  @Column({ type: 'varchar', length: 20, nullable: true, unique: true })
  folio: string | null;

  @ManyToOne(() => Practica, { nullable: true })
  @JoinColumn({
    name: 'id_practica',
    foreignKeyConstraintName: 'FK_solicitud_practica',
  })
  practica: Practica | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({
    name: 'id_docente',
    foreignKeyConstraintName: 'FK_solicitud_docente',
  })
  docente: Usuario | null;

  /** Rol con el que se envió; se conserva aunque el usuario cambie de rol. */
  @Column({ type: 'varchar', length: 20, default: 'ALUMNO' })
  rol_solicitante: 'ALUMNO' | 'DOCENTE';

  /** Momento en que el docente dio o negó su visto bueno. */
  @Column({ type: 'timestamptz', nullable: true })
  fecha_revision: Date | null;

  @Column({ type: 'text', nullable: true })
  comentario_revision: string | null;

  @Column({ type: 'boolean', default: false })
  entrega_inmediata: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_entrega_programada: Date | null;

  /** Pasado este instante sin entrega, la papeleta se cancela sola. */
  @Column({ type: 'timestamptz', nullable: true })
  fecha_limite_tolerancia: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_entrega_real: Date | null;

    /** Encargado que entregó el material. */
  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({
    name: 'id_entrego',
    foreignKeyConstraintName: 'FK_solicitud_entrego',
  })
  entrego: Usuario | null;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_cancelacion: Date | null;

  @Column({ type: 'text', nullable: true })
  motivo_cancelacion: string | null;

  @OneToMany(() => DetallePapeleta, (detalle) => detalle.solicitud)
  detalles_papeleta: DetallePapeleta[];
}
