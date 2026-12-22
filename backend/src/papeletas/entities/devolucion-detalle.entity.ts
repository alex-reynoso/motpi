import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { DetallePapeleta } from './detalle-papeleta.entity';

export enum CondicionDevolucion {
  BUENO = 'BUENO',
  SUCIO = 'SUCIO',
  DANADO = 'DANADO',
  PERDIDO = 'PERDIDO',
}

/** Condición en la que regresó un renglón no consumible. */
@Entity('devoluciones_detalle')
export class DevolucionDetalle {
  @PrimaryGeneratedColumn('uuid', { name: 'id_devolucion' })
  id_devolucion: string;

  @OneToOne(() => DetallePapeleta, (d) => d.devolucion, { nullable: false })
  @JoinColumn({ name: 'id_detalle' })
  detalle: DetallePapeleta;

  @Column({ type: 'varchar', length: 15 })
  condicion: CondicionDevolucion;

  @Column({ type: 'integer', default: 0 })
  cantidad_afectada: number;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @CreateDateColumn({ name: 'fecha', type: 'timestamptz' })
  fecha: Date;
}
