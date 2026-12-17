import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('reactivos')
export class Reactivo {
  @PrimaryGeneratedColumn('uuid', { name: 'id_reactivo' })
  id: string;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'varchar', length: 30, nullable: true, unique: true })
  numeroCas: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  formulaQuimica: string | null;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'varchar', length: 30, default: 'GRAMOS' })
  unidadMedida: string;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0 })
  existenciaMinima: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'fecha_registro' })
  fechaRegistro: Date;
}
