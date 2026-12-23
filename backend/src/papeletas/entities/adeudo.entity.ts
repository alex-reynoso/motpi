import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Check,
} from 'typeorm';

import { Usuario } from '../../usuarios/entities/usuarios.entity';
import { DetallePapeleta } from './detalle-papeleta.entity';

export type TipoAdeudo = 'LIMPIEZA' | 'DANO' | 'PERDIDA' | 'NO_DEVUELTO';

/**
 * Adeudo por material no consumible. `NO_DEVUELTO` se genera al vencer el plazo
 * y se cierra con la devolución; los demás nacen al revisar el material.
 */
@Entity('adeudos')
@Check(
  'CHK_adeudo_tipo',
  `"tipo" IN ('LIMPIEZA', 'DANO', 'PERDIDA', 'NO_DEVUELTO')`,
)
@Index('UQ_adeudo_no_devuelto', ['detalle'], {
  unique: true,
  where: `"tipo" = 'NO_DEVUELTO'`,
})
@Check('CHK_adeudo_estado', `"estado" IN ('PENDIENTE', 'LIQUIDADO')`)
@Check('CHK_adeudo_cantidad', `"cantidad" > 0`)
export class Adeudo {
  @PrimaryGeneratedColumn('uuid', { name: 'id_adeudo' })
  id_adeudo: string;

  @ManyToOne(() => Usuario, { nullable: false })
  @JoinColumn({
    name: 'id_usuario',
    foreignKeyConstraintName: 'FK_adeudo_usuario',
  })
  usuario: Usuario;

  @ManyToOne(() => DetallePapeleta, { nullable: false })
  @JoinColumn({
    name: 'id_detalle',
    foreignKeyConstraintName: 'FK_adeudo_detalle',
  })
  detalle: DetallePapeleta;

  @Column({ type: 'varchar', length: 15 })
  tipo: TipoAdeudo;

  @Column({ type: 'integer' })
  cantidad: number;

  @Column({ type: 'text' })
  descripcion: string;

  @Column({ type: 'varchar', length: 15, default: 'PENDIENTE' })
  estado: 'PENDIENTE' | 'LIQUIDADO';

  @CreateDateColumn({ name: 'fecha_creacion', type: 'timestamptz' })
  fecha_creacion: Date;

  @Column({ type: 'timestamptz', nullable: true })
  fecha_liquidacion: Date | null;

  /** Encargado que lo dio por saldado; nulo si se cerró con la devolución. */
  @ManyToOne(() => Usuario, { nullable: true })
  @JoinColumn({
    name: 'id_liquido',
    foreignKeyConstraintName: 'FK_adeudo_liquido',
  })
  liquido: Usuario | null;

  @Column({ type: 'text', nullable: true })
  nota_liquidacion: string | null;
}
