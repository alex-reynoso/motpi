import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  Check,
  Unique,
} from 'typeorm';

import { Material } from '../../materiales/entities/material.entity';
import { SolicitudPrestamo } from '../../prestamos/entities/solicitud-prestamo.entity';
import { Reactivo } from '../../reactivos/entities/reactivo.entity';
import { AsignacionLote } from './asignacion-lote.entity';
import { DevolucionDetalle } from './devolucion-detalle.entity';

/**
 * Renglón de una papeleta: un reactivo o un material, nunca ambos.
 *
 * Un trigger impide modificarlo tras el envío. `unidad`, `consumible` y
 * `horas_prestamo` son copias: si el catálogo cambia, la papeleta conserva las
 * condiciones con las que se autorizó.
 */
@Entity('detalle_papeleta')
@Unique('UQ_detalle_papeleta_reactivo', ['solicitud', 'reactivo'])
@Unique('UQ_detalle_papeleta_material', ['solicitud', 'material'])
@Check(
  'CHK_detalle_un_articulo',
  `num_nonnulls("id_reactivo", "id_material") = 1`,
)
@Check('CHK_detalle_cantidad', `"cantidad" > 0`)
export class DetallePapeleta {
  @PrimaryGeneratedColumn('uuid', { name: 'id_detalle' })
  id_detalle: string;

  @ManyToOne(() => SolicitudPrestamo, (s) => s.detalles_papeleta, {
    nullable: false,
  })
  @JoinColumn({
    name: 'id_solicitud',
    foreignKeyConstraintName: 'FK_detalle_papeleta_solicitud',
  })
  solicitud: SolicitudPrestamo;

  @ManyToOne(() => Reactivo, { nullable: true })
  @JoinColumn({
    name: 'id_reactivo',
    foreignKeyConstraintName: 'FK_detalle_papeleta_reactivo',
  })
  reactivo: Reactivo | null;

  @ManyToOne(() => Material, { nullable: true })
  @JoinColumn({
    name: 'id_material',
    foreignKeyConstraintName: 'FK_detalle_papeleta_material',
  })
  material: Material | null;

  /** PostgreSQL entrega `numeric` como texto; convertir con `Number()`. */
  @Column({ type: 'decimal', precision: 12, scale: 3 })
  cantidad: number;

  @Column({ type: 'varchar', length: 30 })
  unidad: string;

  @Column({ type: 'boolean' })
  consumible: boolean;

  @Column({ type: 'integer', nullable: true })
  horas_prestamo: number | null;

  @OneToMany(() => AsignacionLote, (a) => a.detalle)
  asignaciones: AsignacionLote[];

  @OneToOne(() => DevolucionDetalle, (d) => d.detalle)
  devolucion: DevolucionDetalle | null;
}
