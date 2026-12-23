import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { SolicitudPrestamo } from '../../prestamos/entities/solicitud-prestamo.entity';

/**
 * Resultado de verificar la identidad de quien recibe el material.
 * No almacena huellas ni plantillas biométricas, solo el resultado.
 */
@Entity('verificaciones_biometricas')
export class VerificacionBiometrica {
  @PrimaryGeneratedColumn('uuid', { name: 'id_verificacion' })
  id_verificacion: string;

  @ManyToOne(() => SolicitudPrestamo, { nullable: false })
  @JoinColumn({
    name: 'id_solicitud',
    foreignKeyConstraintName: 'FK_verificacion_solicitud',
  })
  solicitud: SolicitudPrestamo;

  @Column({ type: 'varchar', length: 30 })
  metodo: string;

  @Column({ type: 'boolean' })
  verificada: boolean;

  /** `true` mientras no haya lector físico conectado. */
  @Column({ type: 'boolean' })
  simulada: boolean;

  @Column({ type: 'text', nullable: true })
  detalle: string | null;

  @CreateDateColumn({ name: 'fecha', type: 'timestamptz' })
  fecha: Date;
}
