import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Bitácora de todas las evaluaciones del motor, con las entradas completas
 * para poder reconstruir por qué se tomó cada decisión.
 */
@Entity('auditoria_motpi')
export class AuditoriaMotpi {
  @PrimaryGeneratedColumn('uuid', { name: 'id_auditoria' })
  id_auditoria: string;

  @Column({ type: 'varchar', length: 30 })
  origen: string;

  @Column({ type: 'uuid', nullable: true })
  id_usuario: string | null;

  /** Nulo en validaciones previas, que no crean solicitud. */
  @Column({ type: 'uuid', nullable: true })
  id_solicitud: string | null;

  @Column({ type: 'varchar', length: 40 })
  accion: string;

  @Column({ type: 'jsonb' })
  sujeto: object;

  @Column({ type: 'jsonb' })
  recurso: object;

  @Column({ type: 'jsonb' })
  contexto: object;

  @Column({ type: 'varchar', length: 20 })
  decision: string;

  @Column({ type: 'text' })
  justificacion: string;

  @Column({ type: 'jsonb', default: [] })
  reglas: object[];

  @CreateDateColumn({ name: 'fecha', type: 'timestamptz' })
  fecha: Date;
}
