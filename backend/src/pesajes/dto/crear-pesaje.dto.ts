import { IsNumber, IsUUID, Min } from 'class-validator';

export class CrearPesajeDto {
  @IsUUID('4')
  idLote: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  pesoNuevo: number;
}
