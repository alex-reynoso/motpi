import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  Check,
} from 'typeorm';

import { Usuario } from '../../usuarios/entities/usuarios.entity';
import { DetallePapeleta } from './detalle-papeleta.entity';

export enum CondicionDevolucion {
  BUENO = 'BUENO',
  SUCIO = 'SUCIO',
  DANADO = 'DANADO',
  PERDIDO = 'PERDIDO',
}

/**
 * Piezas de un renglón recibidas en una misma condición. Un renglón puede tener
 * varios registros: se devuelve por partes y con piezas en distinto estado.
 */
@Entity('devoluciones_detalle')
@Check(
  'CHK_devolucion_condicion',
  `"condicion" IN ('BUENO', 'SUCIO', 'DANADO', 'PERDIDO')`,
)
@Check('CHK_devolucion_cantidad', `"cantidad" > 0`)
@Index('IDX_devolucion_detalle', ['detalle'])
export class DevolucionDetalle {
  @PrimaryGeneratedColumn('uuid', { name: 'id_devolucion' })
  id_devolucion: string;

  @ManyToOne(() => DetallePapeleta, (d) => d.devoluciones, { nullable: false })
  @JoinColumn({
    name: 'id_detalle',
    foreignKeyConstraintName: 'FK_devolucion_detalle',
  })
  detalle: DetallePapeleta;

  @Column({ type: 'varchar', length: 15 })
  condicion: CondicionDevolucion;

  @Column({ type: 'integer' })
  cantidad: number;

  /** Encargado que revisó el material; nulo en registros anteriores. */
  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({
    name: 'id_recibio',
    foreignKeyConstraintName: 'FK_devolucion_recibio',
  })
  recibio: Usuario | null;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @CreateDateColumn({ name: 'fecha', type: 'timestamptz' })
  fecha: Date;
}
