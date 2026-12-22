import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Lote } from '../../lotes/entities/lote.entity';
import { DetallePapeleta } from './detalle-papeleta.entity';

/**
 * Cantidad de un lote apartada para una papeleta.
 *
 * Reservar no toca `lote.existenciaActual`, porque esa cifra es el peso físico
 * que usa la báscula; solo la entrega la descuenta.
 */
@Entity('asignaciones_lote')
export class AsignacionLote {
  @PrimaryGeneratedColumn('uuid', { name: 'id_asignacion' })
  id_asignacion: string;

  @ManyToOne(() => DetallePapeleta, (d) => d.asignaciones, { nullable: false })
  @JoinColumn({ name: 'id_detalle' })
  detalle: DetallePapeleta;

  @ManyToOne(() => Lote, { nullable: false })
  @JoinColumn({ name: 'id_lote' })
  lote: Lote;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  cantidad: number;

  @Column({ type: 'varchar', length: 15, default: 'RESERVADA' })
  estado: 'RESERVADA' | 'ENTREGADA' | 'LIBERADA';
}
