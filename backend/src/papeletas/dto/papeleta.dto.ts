import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsJWT,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { CondicionDevolucion } from '../entities/devolucion-detalle.entity';

export class ArticuloPapeletaDto {
  @IsIn(['REACTIVO', 'MATERIAL'])
  tipo: 'REACTIVO' | 'MATERIAL';

  @IsUUID()
  id: string;

  /** En la unidad del catálogo; los materiales solo admiten enteros. */
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  @Max(1_000_000)
  cantidad: number;
}

/** Datos para validar o enviar una papeleta. El solicitante sale de la sesión. */
export class CrearPapeletaDto {
  @IsUUID()
  idPractica: string;

  /** Obligatorio para alumnos; se ignora si quien solicita es docente. */
  @IsOptional()
  @IsUUID()
  idDocente?: string;

  /** ISO 8601 con zona horaria, p. ej. 2026-03-04T16:00:00Z. */
  @IsISO8601({ strict: true })
  fechaEntrega: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ArticuloPapeletaDto)
  articulos: ArticuloPapeletaDto[];
}

export class ModificarPapeletaDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ArticuloPapeletaDto)
  articulos: ArticuloPapeletaDto[];
}

export class EntregarPapeletaDto {
  /** JWT del comprobante del alumno; contiene el `jti` de un solo uso. */
  @IsJWT()
  token: string;

  /**
   * Solo para el lector simulado: permite probar el rechazo de identidad.
   * Un lector físico lo ignora.
   */
  @IsOptional()
  @IsBoolean()
  simularHuellaValida?: boolean;
}

export class DevolucionArticuloDto {
  @IsUUID()
  idDetalle: string;

  @IsEnum(CondicionDevolucion)
  condicion: CondicionDevolucion;

  /** Piezas sucias, dañadas o perdidas. Si se omite, son todas. */
  @IsOptional()
  @IsInt()
  @Min(1)
  cantidadAfectada?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  observaciones?: string;
}

export class DevolverPapeletaDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => DevolucionArticuloDto)
  articulos: DevolucionArticuloDto[];
}
