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

import { TokenAutorizacion } from '../../prestamos/entities/token-autorizacion.entity';
import { Usuario } from '../../usuarios/entities/usuarios.entity';
import { DetallePapeleta } from './detalle-papeleta.entity';

export enum CondicionDevolucion {
  DEVUELTO_OK = 'DEVUELTO_OK',
  SIN_LIMPIAR = 'SIN_LIMPIAR',
  CON_DANO = 'CON_DAÑO',
  PERDIDO = 'PERDIDO',
}

/**
 * Piezas de un renglón recibidas en una misma condición. Un renglón puede tener
 * varios registros: se devuelve por partes y con piezas en distinto estado.
 */
@Entity('devoluciones_detalle')
@Check(
  'CHK_devolucion_condicion',
  `"condicion" IN ('DEVUELTO_OK', 'SIN_LIMPIAR', 'CON_DAÑO', 'PERDIDO')`,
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

  /** `jti` consumido en la entrega que esta devolución cierra. */
  @ManyToOne(() => TokenAutorizacion, { nullable: true })
  @JoinColumn({ name: 'jti', foreignKeyConstraintName: 'FK_devolucion_token' })
  token: TokenAutorizacion | null;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @CreateDateColumn({ name: 'fecha', type: 'timestamptz' })
  fecha: Date;
}
