import type { Decision } from '../engine.service';

export type NivelCarrera = 'TECNOLOGO' | 'INGENIERO';

export type AccionPapeleta =
  | 'SOLICITAR_PAPELETA'
  | 'MODIFICAR_PAPELETA'
  | 'REVISAR_PAPELETA'
  | 'RECIBIR_PAPELETA'
  | 'PREPARAR_PAPELETA'
  | 'DEVOLVER_MATERIAL'
  | 'GENERAR_ADEUDO'
  | 'LIQUIDAR_ADEUDO';

/** Quién pide. */
export interface SujetoPapeleta {
  id: string;
  rol: string;
  nivelCarrera: NivelCarrera | null;
  condicionAcademica: string | null;
}

/** Qué pide: cada renglón, con su disponibilidad al momento de evaluar. */
export interface ArticuloPapeleta {
  id: string;
  tipo: 'REACTIVO' | 'MATERIAL';
  nombre: string;
  unidad: string;
  cantidadSolicitada: number;
  cantidadDisponible: number;
  soloDocente: boolean;
  entregaInmediata: boolean;
  consumible?: boolean;
}

/** En qué circunstancias lo pide. */
export interface ContextoPapeleta {
  /** Se recibe como dato para que las reglas sean puras y comprobables. */
  ahora: Date;
  fechaEntrega: Date;
  practicaInscrita: boolean;
  docenteRelacionado: boolean;
  /** Folio de otra papeleta vigente para la misma práctica, si existe. */
  folioDuplicado: string | null;
  /** Estado actual; nulo si todavía no se envía. */
  estadoPapeleta: string | null;
  /** Solo para papeletas de docente: imparte la materia de la práctica. */
  practicaImpartida?: boolean;
  /** Solo en la revisión: es el docente elegido por el alumno. */
  esDocenteResponsable?: boolean;
  /** Solo en operaciones del almacén. */
  prestamoActivo?: boolean;
  tipoAdeudo?: string;
  plazoVencido?: boolean;
  estadoAdeudo?: string;
  /** Solo se conoce en la entrega. */
  identidadVerificada?: boolean;
}

export interface EvaluacionPapeleta {
  sujeto: SujetoPapeleta;
  recursos: ArticuloPapeleta[];
  accion: AccionPapeleta;
  contexto: ContextoPapeleta;
}

export interface ResultadoRegla {
  codigo: string;
  cumple: boolean;
  mensaje: string;
}

export interface ResultadoPapeleta {
  decision: Decision;
  justificacion: string;
  reglas: ResultadoRegla[];
}

/**
 * Regla institucional. Debe ser una función pura: sin consultas a la base de
 * datos ni al reloj, para obtener siempre la misma decisión con los mismos datos.
 */
export interface ReglaPapeleta {
  codigo: string;
  acciones: AccionPapeleta[];
  /** Roles a los que aplica; si se omite, a todos. */
  roles?: string[];
  evaluar(e: EvaluacionPapeleta): { cumple: boolean; mensaje: string };
}
