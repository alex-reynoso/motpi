import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Usuario } from '../../usuarios/entities/usuarios.entity';
import { DetallePapeleta } from './detalle-papeleta.entity';

export type TipoAdeudo = 'LIMPIEZA' | 'DANO' | 'PERDIDA';

/**
 * Adeudo por material no consumible sucio, dañado o perdido.
 * El retraso no se guarda: se calcula de la fecha límite del préstamo.
 */
@Entity('adeudos')
export class Adeudo {
  @PrimaryGeneratedColumn('uuid', { name: 'id_adeudo' })
  id_adeudo: string;

  @ManyToOne(() => Usuario, { nullable: false })
  @JoinColumn({ name: 'id_usuario' })
  usuario: Usuario;

  @ManyToOne(() => DetallePapeleta, { nullable: false })
  @JoinColumn({ name: 'id_detalle' })
  detalle: DetallePapeleta;

  @Column({ type: 'varchar', length: 15 })
  tipo: TipoAdeudo;

  @Column({ type: 'integer' })
  cantidad: number;

  @Column({ type: 'text' })
  descripcion: string;

  @Column({ type: 'varchar', length: 15, default: 'PENDIENTE' })
  estado: 'PENDIENTE' | 'LIQUIDADO';

  @CreateDateColumn({ name: 'fecha_creacion', type: 'timestamptz' })
  fecha_creacion: Date;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_liquidacion: Date | null;
}
