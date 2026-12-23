import { ROL } from '../../auth/roles';
import type { ReglaPapeleta } from './tipos';

/** El docente solo pide material para lo que imparte. */
const practicaImpartida: ReglaPapeleta = {
  codigo: 'PRACTICA_IMPARTIDA',
  acciones: ['SOLICITAR_PAPELETA'],
  roles: [ROL.DOCENTE],
  evaluar: ({ contexto }) =>
    contexto.practicaImpartida
      ? {
          cumple: true,
          mensaje: 'La práctica pertenece a una materia que impartes.',
        }
      : {
          cumple: false,
          mensaje: 'La práctica no pertenece a una materia que impartes.',
        },
};

/** El visto bueno corresponde al docente que el alumno eligió, no a otro. */
const docenteResponsable: ReglaPapeleta = {
  codigo: 'DOCENTE_RESPONSABLE',
  acciones: ['REVISAR_PAPELETA'],
  evaluar: ({ sujeto, contexto }) =>
    sujeto.rol === ROL.DOCENTE && contexto.esDocenteResponsable
      ? { cumple: true, mensaje: 'Eres el docente responsable.' }
      : {
          cumple: false,
          mensaje: 'Solo el docente responsable puede revisar esta papeleta.',
        },
};

/** Una papeleta ya resuelta no puede volver a decidirse. */
const pendienteDeRevision: ReglaPapeleta = {
  codigo: 'PENDIENTE_DE_REVISION',
  acciones: ['REVISAR_PAPELETA'],
  evaluar: ({ contexto }) =>
    contexto.estadoPapeleta === 'PENDIENTE'
      ? { cumple: true, mensaje: 'La papeleta espera tu visto bueno.' }
      : {
          cumple: false,
          mensaje: `La papeleta no espera visto bueno: su estado es ${contexto.estadoPapeleta}.`,
        },
};

export const REGLAS_DOCENTE: ReglaPapeleta[] = [
  practicaImpartida,
  docenteResponsable,
  pendienteDeRevision,
];
