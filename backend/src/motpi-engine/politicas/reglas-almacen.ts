import { ROL } from '../../auth/roles';
import type { ReglaPapeleta } from './tipos';

const PERSONAL: string[] = [ROL.ENCARGADO, ROL.ADMINISTRADOR];

const personalAlmacen: ReglaPapeleta = {
  codigo: 'PERSONAL_ALMACEN',
  acciones: ['PREPARAR_PAPELETA', 'DEVOLVER_MATERIAL', 'LIQUIDAR_ADEUDO'],
  evaluar: ({ sujeto }) =>
    PERSONAL.includes(sujeto.rol)
      ? { cumple: true, mensaje: 'La operación la realiza el almacén.' }
      : {
          cumple: false,
          mensaje: 'Solo el personal del almacén puede hacer esta operación.',
        },
};

const papeletaAutorizada: ReglaPapeleta = {
  codigo: 'PAPELETA_AUTORIZADA',
  acciones: ['PREPARAR_PAPELETA'],
  evaluar: ({ contexto }) =>
    contexto.estadoPapeleta === 'AUTORIZADA'
      ? { cumple: true, mensaje: 'La papeleta está autorizada.' }
      : {
          cumple: false,
          mensaje: `Solo se preparan papeletas autorizadas; esta se encuentra en estado ${contexto.estadoPapeleta}.`,
        },
};

const prestamoActivo: ReglaPapeleta = {
  codigo: 'PRESTAMO_ACTIVO',
  acciones: ['DEVOLVER_MATERIAL'],
  evaluar: ({ contexto }) =>
    contexto.prestamoActivo
      ? { cumple: true, mensaje: 'El préstamo está activo.' }
      : { cumple: false, mensaje: 'La papeleta no tiene un préstamo activo.' },
};

/** Lo consumido con autorización no se devuelve ni puede generar adeudo. */
const sinConsumibles: ReglaPapeleta = {
  codigo: 'CONSUMIBLES_EXCLUIDOS',
  acciones: ['DEVOLVER_MATERIAL'],
  evaluar: ({ recursos }) => {
    const consumibles = recursos.filter((r) => r.consumible);
    return consumibles.length === 0
      ? { cumple: true, mensaje: 'Todo el material es retornable.' }
      : {
          cumple: false,
          mensaje: `Los consumibles no se devuelven: ${consumibles.map((r) => r.nombre).join(', ')}.`,
        };
  },
};

const cantidadPendiente: ReglaPapeleta = {
  codigo: 'CANTIDAD_PENDIENTE',
  acciones: ['DEVOLVER_MATERIAL'],
  evaluar: ({ recursos }) => {
    const excedidos = recursos.filter(
      (r) => r.cantidadSolicitada > r.cantidadDisponible,
    );
    return excedidos.length === 0
      ? { cumple: true, mensaje: 'Las cantidades corresponden al préstamo.' }
      : {
          cumple: false,
          mensaje: `Declaras más piezas de las pendientes: ${excedidos
            .map(
              (r) =>
                `${r.nombre} (${r.cantidadSolicitada} de ${r.cantidadDisponible})`,
            )
            .join(', ')}.`,
        };
  },
};

/**
 * El adeudo por no devolver se cierra al registrar la devolución. Liquidarlo a
 * mano dejaría el material fuera del inventario sin explicación.
 */
const adeudoLiquidable: ReglaPapeleta = {
  codigo: 'ADEUDO_LIQUIDABLE',
  acciones: ['LIQUIDAR_ADEUDO'],
  evaluar: ({ contexto }) => {
    if (contexto.estadoAdeudo !== 'PENDIENTE') {
      return { cumple: false, mensaje: 'El adeudo ya fue liquidado.' };
    }
    return contexto.tipoAdeudo === 'NO_DEVUELTO'
      ? {
          cumple: false,
          mensaje:
            'Este adeudo se cierra al registrar la devolución o la pérdida del material.',
        }
      : { cumple: true, mensaje: 'El adeudo está pendiente.' };
  },
};

/** Consumir lo autorizado es el uso esperado: no queda nada por devolver. */
const consumoAutorizado: ReglaPapeleta = {
  codigo: 'CONSUMO_AUTORIZADO',
  acciones: ['GENERAR_ADEUDO'],
  evaluar: ({ recursos }) => {
    const consumibles = recursos.filter((r) => r.consumible);
    return consumibles.length === 0
      ? { cumple: true, mensaje: 'El material es retornable.' }
      : {
          cumple: false,
          mensaje: `Su consumo fue autorizado, no genera adeudo: ${consumibles.map((r) => r.nombre).join(', ')}.`,
        };
  },
};

const CAUSAS: Record<string, string> = {
  LIMPIEZA: 'Se recibió sin limpiar.',
  DANO: 'Se recibió con daños.',
  PERDIDA: 'Se declaró perdido.',
  NO_DEVUELTO: 'No se devolvió dentro de su plazo.',
};

const causaAdeudo: ReglaPapeleta = {
  codigo: 'CAUSA_DE_ADEUDO',
  acciones: ['GENERAR_ADEUDO'],
  evaluar: ({ contexto }) => {
    const causa = CAUSAS[contexto.tipoAdeudo ?? ''];
    if (!causa) {
      return { cumple: false, mensaje: 'El adeudo no tiene una causa válida.' };
    }
    if (contexto.tipoAdeudo === 'NO_DEVUELTO' && !contexto.plazoVencido) {
      return {
        cumple: false,
        mensaje: 'El plazo de devolución no ha vencido.',
      };
    }
    return { cumple: true, mensaje: causa };
  },
};

/** Operaciones del almacén sobre papeletas, préstamos y adeudos. */
export const REGLAS_ALMACEN: ReglaPapeleta[] = [
  personalAlmacen,
  papeletaAutorizada,
  prestamoActivo,
  sinConsumibles,
  cantidadPendiente,
  consumoAutorizado,
  causaAdeudo,

  adeudoLiquidable,
];
