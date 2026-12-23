import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Check,
} from 'typeorm';

@Entity('reactivos')
@Check('CHK_reactivos_metodo', `"metodoAsignacion" IN ('FIFO', 'FEFO')`)
@Check('CHK_reactivos_ghs', `"pictogramasGhs" <@ ARRAY['GHS01','GHS02','GHS03','GHS04','GHS05','GHS06','GHS07','GHS08','GHS09']::text[]`)
export class Reactivo {
  @PrimaryGeneratedColumn('uuid', { name: 'id_reactivo' })
  id: string;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'varchar', length: 30, nullable: true, unique: true })
  numeroCas: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  formulaQuimica: string | null;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  @Column({ type: 'varchar', length: 30, default: 'GRAMOS' })
  unidadMedida: string;

  @Column({ type: 'decimal', precision: 12, scale: 3, default: 0 })
  existenciaMinima: number;

  // --- Seguridad química (GHS) ---

  @Column({ type: 'varchar', length: 200, nullable: true })
  clasificacionPeligrosidad: string | null;

  /** "Peligro" o "Atención", según el GHS. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  palabraAdvertencia: string | null;

  /** Códigos GHS01 a GHS09. */
  @Column({ type: 'text', array: true, default: '{}' })
  pictogramasGhs: string[];

  @Column({ type: 'text', array: true, default: '{}' })
  frasesH: string[];

  @Column({ type: 'text', nullable: true })
  medidasSeguridad: string | null;

  // --- Reglas de solicitud ---

  @Column({ type: 'boolean', default: false })
  soloDocente: boolean;

  /** Exime de las 24 horas de anticipación. */
  @Column({ type: 'boolean', default: false })
  entregaInmediata: boolean;

  @Column({ type: 'varchar', length: 4, default: 'FEFO' })
  metodoAsignacion: 'FIFO' | 'FEFO';

  /** La BD lo genera si no se indica. */
  @Column({
    type: 'varchar',
    length: 40,
    unique: true,
    default: () =>
      `concat('REA-', upper(substr(encode(uuid_send(uuid_generate_v4()), 'hex'), 1, 12)))`,
  })
  codigoQr: string;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'fecha_registro' })
  fechaRegistro: Date;
}
