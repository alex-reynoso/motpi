import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Reactivo } from '../../reactivos/entities/reactivo.entity';

@Entity('lotes')
export class Lote {
  @PrimaryGeneratedColumn('uuid', { name: 'id_lote' })
  id: string;

  @ManyToOne(() => Reactivo, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'id_reactivo',
    foreignKeyConstraintName: 'FK_lotes_reactivos',
  })
  reactivo: Reactivo;

  @Column({ type: 'varchar', length: 80, unique: true })
  codigo: string;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  cantidadInicial: number;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  existenciaActual: number;

  @Column({ type: 'date' })
  fechaEntrada: string;

  @Column({ type: 'date', nullable: true })
  fechaCaducidad: string | null;

  @CreateDateColumn({ name: 'fecha_registro' })
  fechaRegistro: Date;
}
