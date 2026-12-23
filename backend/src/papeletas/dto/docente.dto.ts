import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CrearPracticaDto {
  @IsInt()
  idMateria: number;

  @IsInt()
  @Min(1)
  @Max(999)
  numero: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descripcion?: string;

  @IsOptional()
  @IsBoolean()
  requiereVistoBueno?: boolean;
}

/** La materia no cambia: las papeletas ya enviadas dependen de ella. */
export class EditarPracticaDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999)
  numero?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descripcion?: string;

  @IsOptional()
  @IsBoolean()
  requiereVistoBueno?: boolean;

  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}

export class RechazarPapeletaDto {
  /** Obligatorio: el alumno debe saber qué corregir. */
  @IsString()
  @Matches(/\S/, { message: 'Escribe el motivo del rechazo.' })
  @MaxLength(500)
  motivo: string;
}
