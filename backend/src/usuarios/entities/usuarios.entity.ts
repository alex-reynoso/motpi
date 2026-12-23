
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  Check,
} from 'typeorm';
import { Rol } from './roles.entity';
import { Laboratorio } from '../../laboratorios/entities/laboratorios.entity';

@Entity('usuarios')
@Check('CHK_condicion_academica', `"condicion_academica" IS NULL OR "condicion_academica" IN ('REGULAR', 'IRREGULAR')`)
@Check('CHK_nivel_carrera', `"nivel_carrera" IS NULL OR "nivel_carrera" IN ('TECNOLOGO', 'INGENIERO')`)
export class Usuario {
  @PrimaryGeneratedColumn('uuid', { name: 'id_usuario' })
  id_usuario: string;

  @ManyToOne(() => Rol, (rol) => rol.usuarios, {
    nullable: false,
    eager: true,
  })
  @JoinColumn({ name: 'id_rol' })
  rol: Rol;

  @Column({ type: 'varchar', length: 100 })
  nombre: string;

  @Column({ type: 'varchar', length: 100 })
  apellido: string;

  @Column({ type: 'varchar', length: 150, unique: true })
  correo: string;

  @Column({ type: 'text', name: 'password_hash' })
  password_hash: string;

  @Column({
    type: 'varchar',
    length: 30,
    nullable: true,
    unique: true,
  })
  matricula: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'ACTIVO',
  })
  estado: string;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
    name: 'condicion_academica',
  })
  condicion_academica: string | null;

  /** Determina el horario de papeletas que aplica MOTPI al alumno. */
  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
    name: 'nivel_carrera',
  })
  nivel_carrera: 'TECNOLOGO' | 'INGENIERO' | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  carrera: string | null;

  /** Indica si hay huella enrolada en el lector; la huella no se guarda aquí. */
  @Column({ type: 'boolean', default: false })
  biometria_registrada: boolean;

  @CreateDateColumn({ name: 'fecha_registro' })
  fecha_registro: Date;

  @OneToMany(() => Laboratorio, (laboratorio) => laboratorio.encargado)
  laboratorios: Laboratorio[];
}
  