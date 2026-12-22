import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MaterialesModule } from '../materiales/materiales.module';
import { Adeudo } from './entities/adeudo.entity';
import { AsignacionLote } from './entities/asignacion-lote.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';
import { DevolucionDetalle } from './entities/devolucion-detalle.entity';
import { VerificacionBiometrica } from './entities/verificacion-biometrica.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Adeudo,
      AsignacionLote,
      DetallePapeleta,
      DevolucionDetalle,
      VerificacionBiometrica,
    ]),
    MaterialesModule,
  ],
  exports: [TypeOrmModule],
})
export class PapeletasModule {}
