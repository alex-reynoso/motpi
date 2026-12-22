import { Injectable } from '@nestjs/common';

import type { Usuario } from '../usuarios/entities/usuarios.entity';

export interface ResultadoHuella {
  metodo: string;
  verificada: boolean;
  simulada: boolean;
  detalle: string;
}

/**
 * Contrato del lector de huella. Para conectar hardware real basta otra
 * implementación registrada con este token en `PapeletasModule`.
 */
export abstract class LectorHuella {
  abstract verificar(
    usuario: Usuario,
    opciones?: { simularHuellaValida?: boolean },
  ): Promise<ResultadoHuella>;
}

/**
 * Sustituto mientras no hay lector conectado. No prueba la identidad de nadie:
 * por eso cada verificación queda marcada como `simulada`.
 */
@Injectable()
export class LectorHuellaSimulado extends LectorHuella {
  verificar(
    usuario: Usuario,
    opciones: { simularHuellaValida?: boolean } = {},
  ): Promise<ResultadoHuella> {
    const verificada =
      usuario.biometria_registrada && (opciones.simularHuellaValida ?? true);

    return Promise.resolve({
      metodo: 'HUELLA_DIGITAL',
      verificada,
      simulada: true,
      detalle: !usuario.biometria_registrada
        ? 'El alumno no tiene huella registrada.'
        : verificada
          ? 'Coincidencia simulada.'
          : 'Rechazo simulado.',
    });
  }
}
