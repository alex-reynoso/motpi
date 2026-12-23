import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Check,
  Unique,
} from 'typeorm';

import { SolicitudPrestamo } from './solicitud-prestamo.entity';

@Entity('prestamos')
@Unique('UQ_prestamo_solicitud', ['solicitud'])
@Check('CHK_fechas_prestamo', `"fecha_devolucion_prevista" > "fecha_entrega"`)
@Check('CHK_devolucion_real', `"fecha_devolucion_real" IS NULL OR "fecha_devolucion_real" >= "fecha_entrega"`)
export class Prestamo {
  @PrimaryGeneratedColumn('uuid', { name: 'id_prestamo' })
  id_prestamo: string;

  @Column({ type: 'timestamp', name: 'fecha_entrega' })
  fecha_entrega: Date;

  @Column({
    type: 'timestamp',
    name: 'fecha_devolucion_prevista',
  })
  fecha_devolucion_prevista: Date;

  @Column({
    type: 'timestamp',
    name: 'fecha_devolucion_real',
    nullable: true,
  })
  fecha_devolucion_real: Date | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'ACTIVO',
  })
  estado: string;

  @ManyToOne(() => SolicitudPrestamo, { nullable: false })
  @JoinColumn({
    name: 'id_solicitud',
    foreignKeyConstraintName: 'FK_prestamo_solicitud',
  })
  solicitud: SolicitudPrestamo;
}