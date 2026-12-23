import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Check,
  Index,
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
@Check(
  'CHK_asignacion_estado',
  `"estado" IN ('RESERVADA', 'ENTREGADA', 'LIBERADA')`,
)
@Check('CHK_asignacion_cantidad', `"cantidad" > 0`)
@Index('IDX_asignacion_reservada', ['lote'], {
  where: `"estado" = 'RESERVADA'`,
})
export class AsignacionLote {
  @PrimaryGeneratedColumn('uuid', { name: 'id_asignacion' })
  id_asignacion: string;

  @ManyToOne(() => DetallePapeleta, (d) => d.asignaciones, { nullable: false })
  @JoinColumn({
    name: 'id_detalle',
    foreignKeyConstraintName: 'FK_asignacion_detalle',
  })
  detalle: DetallePapeleta;

  @ManyToOne(() => Lote, { nullable: false })
  @JoinColumn({
    name: 'id_lote',
    foreignKeyConstraintName: 'FK_asignacion_lote',
  })
  lote: Lote;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  cantidad: number;

  @Column({ type: 'varchar', length: 15, default: 'RESERVADA' })
  estado: 'RESERVADA' | 'ENTREGADA' | 'LIBERADA';
}
