import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Material de laboratorio controlado por cantidad (vidriería y consumibles).
 * El equipo único con número de serie sigue en `Recurso`.
 *
 * `existencia_total` cuenta las piezas del almacén, incluidas las prestadas o
 * con adeudo; `existencia_disponible`, solo las que pueden solicitarse.
 */
@Entity('materiales')
export class Material {
  @PrimaryGeneratedColumn('uuid', { name: 'id_material' })
  id_material: string;

  @Column({ type: 'varchar', length: 150, unique: true })
  nombre: string;

  @Column({ type: 'varchar', length: 60 })
  categoria: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  /** Los consumibles no se devuelven ni generan adeudo. */
  @Column({ type: 'boolean', default: false })
  consumible: boolean;

  @Column({ type: 'integer', default: 0 })
  existencia_total: number;

  @Column({ type: 'integer', default: 0 })
  existencia_disponible: number;

  @Column({ type: 'integer', default: 0 })
  existencia_minima: number;

  @Column({ type: 'boolean', default: false })
  solo_docente: boolean;

  /** Exime de las 24 horas de anticipación. */
  @Column({ type: 'boolean', default: false })
  entrega_inmediata: boolean;

  /** Plazo de devolución propio del material; la BD lo limita a 72 horas. */
  @Column({ type: 'integer', default: 72 })
  horas_maximas_prestamo: number;

  @Column({ type: 'varchar', length: 40, unique: true })
  codigo_qr: string;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'fecha_registro', type: 'timestamptz' })
  fecha_registro: Date;
}
