import {
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';

import { SolicitudPrestamo } from './solicitud-prestamo.entity';
import { Recurso } from '../../inventario/entities/recursos.entity';

@Entity('detalle_solicitud')
@Unique('UQ_solicitud_recurso', ['solicitud', 'recurso'])
export class DetalleSolicitud {
  @PrimaryGeneratedColumn('uuid', { name: 'id_detalle' })
  id_detalle: string;

  @ManyToOne(() => SolicitudPrestamo, { nullable: false })
  @JoinColumn({
    name: 'id_solicitud',
    foreignKeyConstraintName: 'FK_detalle_solicitud',
  })
  solicitud: SolicitudPrestamo;

  @ManyToOne(() => Recurso, { nullable: false })
  @JoinColumn({
    name: 'id_recurso',
    foreignKeyConstraintName: 'FK_detalle_recurso',
  })
  recurso: Recurso;
}