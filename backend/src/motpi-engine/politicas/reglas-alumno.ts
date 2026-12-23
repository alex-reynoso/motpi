import { ROL, normalizarRol } from '../../auth/roles';
import {
  HORA_MS,
  MINUTO_MS,
  fechaHoraLegible,
  horaLocal,
} from '../../common/fechas';
import type { NivelCarrera, ReglaPapeleta } from './tipos';

/** Ventana de entrega por nivel; ambos extremos están permitidos. */
export const HORARIOS_PAPELETA: Record<
  NivelCarrera,
  { inicio: string; fin: string; etiqueta: string }
> = {
  TECNOLOGO: { inicio: '07:30', fin: '14:30', etiqueta: 'Tecnólogo' },
  INGENIERO: { inicio: '15:00', fin: '20:00', etiqueta: 'Ingeniero' },
};

export const ANTICIPACION_MINIMA_HORAS = 24;
export const TOLERANCIA_ENTREGA_MINUTOS = 15;
export const HORAS_MAXIMAS_PRESTAMO = 72;

const SOLICITANTES: string[] = [ROL.ALUMNO, ROL.DOCENTE];

const listar = (nombres: string[]) => nombres.join(', ');

/**
 * Aplica a todos los roles a propósito: sin ella, un rol sin reglas propias
 * pasaría solo las generales y podría quedar autorizado.
 */
const rolSolicitante: ReglaPapeleta = {
  codigo: 'ROL_SOLICITANTE',
  acciones: ['SOLICITAR_PAPELETA'],
  evaluar: ({ sujeto }) =>
    SOLICITANTES.includes(normalizarRol(sujeto.rol))
      ? { cumple: true, mensaje: 'Tu rol puede solicitar material.' }
      : {
          cumple: false,
          mensaje: 'Solo alumnos y docentes pueden enviar papeletas.',
        },
};

/** Misma política que ya regía el préstamo de equipos. */
const condicionAcademica: ReglaPapeleta = {
  codigo: 'CONDICION_ACADEMICA',
  acciones: ['SOLICITAR_PAPELETA'],
  roles: [ROL.ALUMNO],
  evaluar: ({ sujeto }) =>
    sujeto.condicionAcademica === 'REGULAR'
      ? { cumple: true, mensaje: 'Condición académica regular.' }
      : {
          cumple: false,
          mensaje:
            'Tu condición académica no está registrada como regular. Acude a control escolar.',
        },
};

/** El material se justifica por una práctica que el alumno cursa. */
const practicaYDocente: ReglaPapeleta = {
  codigo: 'PRACTICA_Y_DOCENTE',
  acciones: ['SOLICITAR_PAPELETA'],
  roles: [ROL.ALUMNO],
  evaluar: ({ contexto }) => {
    if (!contexto.practicaInscrita) {
      return {
        cumple: false,
        mensaje: 'La práctica no pertenece a una materia que cursas.',
      };
    }
    if (!contexto.docenteRelacionado) {
      return {
        cumple: false,
        mensaje:
          'El docente seleccionado no imparte la materia de esta práctica en tu grupo.',
      };
    }
    return {
      cumple: true,
      mensaje: 'La práctica y el docente corresponden a tu inscripción.',
    };
  },
};

/**
 * Reparte la atención del almacén por nivel. Se evalúa la hora en que se
 * recogerá el material: es cuando se necesita personal en ventanilla.
 */
const horarioPorCarrera: ReglaPapeleta = {
  codigo: 'HORARIO_CARRERA',
  acciones: ['SOLICITAR_PAPELETA'],
  roles: [ROL.ALUMNO],
  evaluar: ({ sujeto, contexto }) => {
    if (!sujeto.nivelCarrera) {
      return {
        cumple: false,
        mensaje:
          'Tu perfil no indica si eres Tecnólogo o Ingeniero, por lo que no se puede asignar horario.',
      };
    }
    const { inicio, fin, etiqueta } = HORARIOS_PAPELETA[sujeto.nivelCarrera];
    const hora = horaLocal(contexto.fechaEntrega);
    const cumple = hora >= inicio && hora <= fin;
    return {
      cumple,
      mensaje: cumple
        ? `La entrega de las ${hora} está dentro del horario de ${etiqueta} (${inicio} a ${fin}).`
        : `La entrega de las ${hora} está fuera del horario de ${etiqueta}, que es de ${inicio} a ${fin}.`,
    };
  },
};

/**
 * Da tiempo al almacén para preparar la charola. Basta un artículo sin entrega
 * inmediata para exigir el plazo, porque la papeleta se entrega completa.
 */
const anticipacionMinima: ReglaPapeleta = {
  codigo: 'ANTICIPACION_24H',
  acciones: ['SOLICITAR_PAPELETA'],
  evaluar: ({ recursos, contexto }) => {
    const { ahora, fechaEntrega } = contexto;
    const margen = fechaEntrega.getTime() - ahora.getTime();
    // El formulario no captura segundos: se tolera el minuto en curso.
    if (margen < -MINUTO_MS) {
      return { cumple: false, mensaje: 'La fecha de entrega ya pasó.' };
    }

    const conPlazo = recursos.filter((r) => !r.entregaInmediata);
    if (conPlazo.length === 0) {
      return {
        cumple: true,
        mensaje:
          'Todos los materiales están autorizados para entrega inmediata.',
      };
    }
    if (margen >= ANTICIPACION_MINIMA_HORAS * HORA_MS) {
      return {
        cumple: true,
        mensaje: `Se cumple la anticipación mínima de ${ANTICIPACION_MINIMA_HORAS} horas.`,
      };
    }
    const desde = new Date(
      ahora.getTime() + ANTICIPACION_MINIMA_HORAS * HORA_MS,
    );
    return {
      cumple: false,
      mensaje:
        `Se requieren ${ANTICIPACION_MINIMA_HORAS} horas de anticipación para: ` +
        `${listar(conPlazo.map((r) => r.nombre))}. ` +
        `Programa la entrega a partir del ${fechaHoraLegible(desde)}.`,
    };
  },
};

/** Evita apartar dos veces material para el mismo trabajo. */
const noDuplicidad: ReglaPapeleta = {
  codigo: 'NO_DUPLICIDAD',
  acciones: ['SOLICITAR_PAPELETA'],
  evaluar: ({ sujeto, contexto }) =>
    contexto.folioDuplicado
      ? {
          cumple: false,
          mensaje: `Ya tienes la papeleta ${contexto.folioDuplicado} para esta práctica${sujeto.rol === ROL.DOCENTE ? ' en esa fecha y hora' : ''}.`,
        }
      : { cumple: true, mensaje: 'No hay otra papeleta para esta práctica.' },
};

/** Materiales cuyo manejo exige la responsabilidad directa de un docente. */
const exclusivoDocente: ReglaPapeleta = {
  codigo: 'EXCLUSIVO_DOCENTE',
  acciones: ['SOLICITAR_PAPELETA'],
  evaluar: ({ sujeto, recursos }) => {
    const restringidos = recursos.filter((r) => r.soloDocente);
    return restringidos.length === 0 || sujeto.rol === ROL.DOCENTE
      ? {
          cumple: true,
          mensaje:
            restringidos.length === 0
              ? 'Ningún material es exclusivo de docentes.'
              : 'Como docente puedes solicitar material exclusivo.',
        }
      : {
          cumple: false,
          mensaje: `Material exclusivo para docentes: ${listar(restringidos.map((r) => r.nombre))}.`,
        };
  },
};

/** La papeleta se surte completa o no se autoriza. */
const disponibilidad: ReglaPapeleta = {
  codigo: 'DISPONIBILIDAD',
  acciones: ['SOLICITAR_PAPELETA'],
  evaluar: ({ recursos }) => {
    const faltantes = recursos.filter(
      (r) => r.cantidadSolicitada > r.cantidadDisponible,
    );
    return faltantes.length === 0
      ? { cumple: true, mensaje: 'Hay existencias suficientes.' }
      : {
          cumple: false,
          mensaje: `Existencias insuficientes: ${listar(
            faltantes.map(
              (r) =>
                `${r.nombre} (pediste ${r.cantidadSolicitada}, hay ${r.cantidadDisponible} ${r.unidad.toLowerCase()})`,
            ),
          )}.`,
        };
  },
};

/**
 * Lo autorizado debe ser idéntico a lo entregado. La base de datos refuerza
 * esta regla con un trigger.
 */
const inmutabilidad: ReglaPapeleta = {
  codigo: 'PAPELETA_INMUTABLE',
  acciones: ['MODIFICAR_PAPELETA'],
  evaluar: ({ contexto }) =>
    contexto.estadoPapeleta === null
      ? { cumple: true, mensaje: 'La papeleta aún no se envía.' }
      : {
          cumple: false,
          mensaje:
            'La papeleta ya fue enviada y no admite cambios ni materiales adicionales.',
        },
};

const estadoEntregable: ReglaPapeleta = {
  codigo: 'ESTADO_ENTREGABLE',
  acciones: ['RECIBIR_PAPELETA'],
  evaluar: ({ contexto }) => {
    const cumple = ['AUTORIZADA', 'EN_PREPARACION'].includes(
      contexto.estadoPapeleta ?? '',
    );
    return {
      cumple,
      mensaje: cumple
        ? 'La papeleta está autorizada.'
        : `La papeleta no se puede entregar en estado ${contexto.estadoPapeleta}.`,
    };
  },
};

/** Libera el material apartado para que otras personas puedan usarlo. */
const toleranciaEntrega: ReglaPapeleta = {
  codigo: 'TOLERANCIA_15_MIN',
  acciones: ['RECIBIR_PAPELETA', 'REVISAR_PAPELETA', 'PREPARAR_PAPELETA'],
  evaluar: ({ contexto }) => {
    const limite =
      contexto.fechaEntrega.getTime() + TOLERANCIA_ENTREGA_MINUTOS * MINUTO_MS;
    return contexto.ahora.getTime() <= limite
      ? { cumple: true, mensaje: 'La papeleta sigue vigente.' }
      : {
          cumple: false,
          mensaje: `Pasaron los ${TOLERANCIA_ENTREGA_MINUTOS} minutos de tolerancia; la papeleta se cancela.`,
        };
  },
};

const identidad: ReglaPapeleta = {
  codigo: 'IDENTIDAD_VERIFICADA',
  acciones: ['RECIBIR_PAPELETA'],
  evaluar: ({ contexto }) =>
    contexto.identidadVerificada
      ? { cumple: true, mensaje: 'Identidad del solicitante verificada.' }
      : {
          cumple: false,
          mensaje: 'No se pudo verificar la identidad del solicitante.',
        },
};

/** Reglas generales y de alumno, en el orden en que se muestran. */
export const REGLAS_ALUMNO: ReglaPapeleta[] = [
  rolSolicitante,

  condicionAcademica,
  practicaYDocente,
  horarioPorCarrera,
  anticipacionMinima,
  noDuplicidad,
  exclusivoDocente,
  disponibilidad,
  inmutabilidad,
  estadoEntregable,
  toleranciaEntrega,
  identidad,
];
