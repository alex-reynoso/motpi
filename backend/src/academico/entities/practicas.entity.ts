import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

import { Materia } from './materias.entity';

/** Práctica de laboratorio de una materia; toda papeleta se liga a una. */
@Entity('practicas')
@Unique('UQ_practica_materia_numero', ['materia', 'numero'])
export class Practica {
  @PrimaryGeneratedColumn('uuid', { name: 'id_practica' })
  id_practica: string;

  @ManyToOne(() => Materia, { nullable: false })
  @JoinColumn({
    name: 'id_materia',
    foreignKeyConstraintName: 'FK_practica_materia',
  })
  materia: Materia;

  @Column({ type: 'integer' })
  numero: number;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'boolean', default: true })
  activa: boolean;

  /** Si es verdadero, lo autorizado por MOTPI espera al docente. */
  @Column({ type: 'boolean', default: false })
  requiere_visto_bueno: boolean;
}
