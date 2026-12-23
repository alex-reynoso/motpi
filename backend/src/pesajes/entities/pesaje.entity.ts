import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Lote } from '../../lotes/entities/lote.entity';

@Entity('pesajes')
export class Pesaje {
  @PrimaryGeneratedColumn('uuid', { name: 'id_pesaje' })
  id: string;

  @ManyToOne(() => Lote, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'id_lote',
    foreignKeyConstraintName: 'FK_pesajes_lotes',
  })
  lote: Lote;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  pesoAnterior: number;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  pesoNuevo: number;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  cantidadConsumida: number;

  @CreateDateColumn({ name: 'fecha_pesaje' })
  fechaPesaje: Date;
}
