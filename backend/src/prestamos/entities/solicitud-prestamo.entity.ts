import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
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
  @JoinColumn({ name: 'id_usuario' })
  usuario: Usuario;

  // --- Campos propios de la papeleta (tipo = 'PAPELETA') ---

  @Column({ type: 'varchar', length: 15, default: 'EQUIPO' })
  tipo: 'EQUIPO' | 'PAPELETA';

  @Column({ type: 'varchar', length: 20, nullable: true, unique: true })
  folio: string | null;

  @ManyToOne(() => Practica, { nullable: true })
  @JoinColumn({ name: 'id_practica' })
  practica: Practica | null;

  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({ name: 'id_docente' })
  docente: Usuario | null;

  @Column({ type: 'boolean', default: false })
  entrega_inmediata: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_entrega_programada: Date | null;

  /** Pasado este instante sin entrega, la papeleta se cancela sola. */
  @Column({ type: 'timestamptz', nullable: true })
  fecha_limite_tolerancia: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_entrega_real: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_cancelacion: Date | null;

  @Column({ type: 'text', nullable: true })
  motivo_cancelacion: string | null;

  @OneToMany(() => DetallePapeleta, (detalle) => detalle.solicitud)
  detalles_papeleta: DetallePapeleta[];
}
