import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  OneToOne,
  JoinColumn,
  Check,
} from 'typeorm';

import { SolicitudPrestamo } from './solicitud-prestamo.entity';

@Entity('tokens_autorizacion')
@Check('CHK_estado_token', `"estado" IN ('ISSUED', 'CONSUMED', 'REVOKED')`)
export class TokenAutorizacion {
  @PrimaryColumn({ type: 'uuid' })
  jti: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'ISSUED',
  })
  estado: string;

  @CreateDateColumn({ name: 'fecha_emision' })
  fecha_emision: Date;

  @Column({
    type: 'timestamp',
    name: 'fecha_consumo',
    nullable: true,
  })
  fecha_consumo: Date | null;

  @OneToOne(() => SolicitudPrestamo, { nullable: false })
  @JoinColumn({
    name: 'id_solicitud',
    foreignKeyConstraintName: 'FK_token_solicitud',
  })
  solicitud: SolicitudPrestamo;
}