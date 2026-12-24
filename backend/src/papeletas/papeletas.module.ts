import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MaterialesModule } from '../materiales/materiales.module';
import { MotpiEngineModule } from '../motpi-engine/motpi-engine.module';
import { AdeudosService } from './adeudos.service';
import { AlumnoController } from './alumno.controller';
import { AlumnoService } from './alumno.service';
import { CatalogoService } from './catalogo.service';
import { Adeudo } from './entities/adeudo.entity';
import { AsignacionLote } from './entities/asignacion-lote.entity';
import { DetallePapeleta } from './entities/detalle-papeleta.entity';
import { DevolucionDetalle } from './entities/devolucion-detalle.entity';
import { DocenteController } from './docente.controller';
import { DevolucionesService } from './devoluciones.service';
import { DocenteService } from './docente.service';
import { GeneracionAdeudosService } from './generacion-adeudos.service';
import { VerificacionBiometrica } from './entities/verificacion-biometrica.entity';
import { InventarioSoloLecturaGuard } from './guards/inventario-solo-lectura.guard';
import { LectorHuella, LectorHuellaSimulado } from './lector-huella';
import { OperacionPapeletasController } from './operacion.controller';
import { OperacionPapeletasService } from './operacion.service';
import { PapeletasService } from './papeletas.service';
import { ReservasService } from './reservas.service';
import { RevisionService } from './revision.service';
import { ToleranciaService } from './tolerancia.service';
import { VencimientosService } from './vencimientos.service';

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
    MotpiEngineModule,
  ],
  controllers: [
    AlumnoController,
    DocenteController,
    OperacionPapeletasController,
  ],
  providers: [
    // Se ejecuta después de los guards de AuthModule, que identifican al usuario.
    { provide: APP_GUARD, useClass: InventarioSoloLecturaGuard },

    AdeudosService,
    AlumnoService,
    CatalogoService,

    DevolucionesService,
    DocenteService,
    GeneracionAdeudosService,
    ReservasService,
    RevisionService,
    OperacionPapeletasService,
    PapeletasService,

    ToleranciaService,
    VencimientosService,
    // Sustituir aquí al conectar un lector físico.
    { provide: LectorHuella, useClass: LectorHuellaSimulado },
  ],
  exports: [TypeOrmModule],
})
export class PapeletasModule {}
