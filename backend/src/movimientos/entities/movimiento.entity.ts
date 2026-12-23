import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Lote } from '../../lotes/entities/lote.entity';

@Entity('movimientos')
export class Movimiento {
  @PrimaryGeneratedColumn('uuid', { name: 'id_movimiento' })
  id: string;

  @ManyToOne(() => Lote, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'id_lote',
    foreignKeyConstraintName: 'FK_movimientos_lotes',
  })
  lote: Lote;

  @Column({ type: 'varchar', length: 30 })
  tipo: string;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  cantidad: number;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  existenciaAnterior: number;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  existenciaNueva: number;

  @Column({ type: 'text', nullable: true })
  observaciones: string | null;

  @CreateDateColumn({ name: 'fecha_movimiento' })
  fechaMovimiento: Date;
}
