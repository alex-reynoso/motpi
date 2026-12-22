import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Materia } from './materias.entity';

/** Práctica de laboratorio de una materia; toda papeleta se liga a una. */
@Entity('practicas')
export class Practica {
  @PrimaryGeneratedColumn('uuid', { name: 'id_practica' })
  id_practica: string;

  @ManyToOne(() => Materia, { nullable: false })
  @JoinColumn({ name: 'id_materia' })
  materia: Materia;

  @Column({ type: 'integer' })
  numero: number;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'boolean', default: true })
  activa: boolean;
}
