
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from './auth/auth.module';
import { MotpiEngineModule } from './motpi-engine/motpi-engine.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { LaboratoriosModule } from './laboratorios/laboratorios.module';
import { InventarioModule } from './inventario/inventario.module';
import { AcademicoModule } from './academico/academico.module';
import { PrestamosModule } from './prestamos/prestamos.module';
import { ReactivosModule } from './reactivos/reactivos.module';
import { LotesModule } from './lotes/lotes.module';
import { PesajesModule } from './pesajes/pesajes.module';
import { MovimientosModule } from './movimientos/movimientos.module';
import { PapeletasModule } from './papeletas/papeletas.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_DATABASE'),
        autoLoadEntities: true,
        // Ajusta las tablas a las entidades en cada arranque. Puede borrar
        // columnas con datos: poner DB_SYNCHRONIZE=false antes de producción.
        synchronize: configService.get<string>('DB_SYNCHRONIZE') !== 'false',
        // Las migraciones corren antes de sincronizar. Crean lo que las entidades
        // no pueden declarar: extensión uuid, folio y trigger de inmutabilidad.
        // En producción se ejecutan aparte, con `npm run migration:run`.
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        migrationsTableName: 'migraciones',
        migrationsRun:
          configService.get<string>('NODE_ENV') === 'development',
      }),
    }),

    AuthModule,
    MotpiEngineModule,
    UsuariosModule,
    LaboratoriosModule,
    InventarioModule,
    AcademicoModule,
    PrestamosModule,
    ReactivosModule,
    LotesModule,
    PesajesModule,
    MovimientosModule,
    PapeletasModule,
  ],

  controllers: [],
  providers: [],
})
export class AppModule {}
