import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Check,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';

import { SolicitudPrestamo } from '../../prestamos/entities/solicitud-prestamo.entity';
import { Usuario } from '../../usuarios/entities/usuarios.entity';

/**
 * Bitácora de todas las evaluaciones del motor, con las entradas completas
 * para poder reconstruir por qué se tomó cada decisión.
 */
@Entity('auditoria_motpi')
@Check('CHK_auditoria_decision', `"decision" IN ('PERMITIDO', 'DENEGADO')`)
@Index('IDX_auditoria_usuario_fecha', ['id_usuario', 'fecha'])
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

  // Solo declaran las llaves foráneas; el servicio trabaja con los ids.
  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({
    name: 'id_usuario',
    foreignKeyConstraintName: 'FK_auditoria_usuario',
  })
  usuario?: Usuario;

  @ManyToOne(() => SolicitudPrestamo, { nullable: true })
  @JoinColumn({
    name: 'id_solicitud',
    foreignKeyConstraintName: 'FK_auditoria_solicitud',
  })
  solicitud?: SolicitudPrestamo;
}
