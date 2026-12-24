// Contratos de /api/v1/alumno, /docente y /almacen. Las fechas llegan como texto ISO 8601.

export interface Perfil {
  id: string
  nombre: string
  apellido: string
  correo: string
  numeroRegistro: string | null
  carrera: string | null
  nivelCarrera: 'TECNOLOGO' | 'INGENIERO' | null
  estado: string
  condicionAcademica: string | null
  biometriaRegistrada: boolean
  docentes: { id: string; nombre: string; materias: string[] }[]
}

export interface Reglas {
  horario: { inicio: string; fin: string; etiqueta: string } | null
  anticipacionHoras: number
  toleranciaMinutos: number
  horasMaximasPrestamo: number
}

export interface Practica {
  id: string
  numero: number
  nombre: string
  materia: string
  requiereVistoBueno: boolean
  docentes: { id: string; nombre: string }[]
}

export type TipoArticulo = 'REACTIVO' | 'MATERIAL'

export interface Articulo {
  id: string
  tipo: TipoArticulo
  nombre: string
  categoria: string
  descripcion: string | null
  unidad: string
  consumible: boolean
  disponible: number
  disponibilidad: 'DISPONIBLE' | 'BAJO' | 'AGOTADO'
  soloDocente: boolean
  entregaInmediata: boolean
  horasMaximasPrestamo: number | null
  codigoQr: string
  seguridad: {
    numeroCas: string | null
    formula: string | null
    clasificacion: string | null
    palabraAdvertencia: string | null
    pictogramas: string[]
    frasesH: string[]
    medidas: string | null
  } | null
  lotes: {
    metodo: 'FIFO' | 'FEFO'
    disponibles: {
      codigo: string
      fechaCaducidad: string | null
      disponible: number
    }[]
  } | null
}

export interface DatosPapeleta {
  idPractica: string
  /** Se omite cuando solicita el propio docente. */
  idDocente?: string
  fechaEntrega: string
  articulos: { tipo: TipoArticulo; id: string; cantidad: number }[]
}

export interface ResultadoEvaluacion {
  decision: 'PERMITIDO' | 'DENEGADO'
  justificacion: string
  reglas: { codigo: string; cumple: boolean; mensaje: string }[]
}

export type EstadoPapeleta =
  | 'PENDIENTE'
  | 'AUTORIZADA'
  | 'DENEGADA'
  | 'EN_PREPARACION'
  | 'ENTREGADA'
  | 'DEVUELTA'
  | 'CANCELADA'
  | 'CANCELADA_TOLERANCIA'

export interface RenglonPapeleta {
  id: string
  tipo: TipoArticulo
  nombre: string
  cantidad: number
  unidad: string
  consumible: boolean
  fechaLimiteDevolucion: string | null
  lotes: { codigo: string; fechaCaducidad: string | null; cantidad: number }[]
    /** Piezas sin devolver; siempre cero en los consumibles. */
  pendiente: number
  /** Estado de las piezas retornables, desde la entrega. */
  estados: {
    estado: 'PENDIENTE' | 'DEVUELTO_OK' | 'SIN_LIMPIAR' | 'CON_DAÑO' | 'PERDIDO'
    cantidad: number
    observaciones: string | null
    fecha: string | null
    recibio: string | null
  }[]
}

export interface Papeleta {
  id: string
  folio: string
  estado: EstadoPapeleta
  fechaSolicitud: string
  fechaEntrega: string
  fechaLimiteTolerancia: string
  fechaEntregaReal: string | null
  /** Encargado que entregó el material. */
  entrego: string | null
  fechaCancelacion: string | null
  motivoCancelacion: string | null
  fechaRevision: string | null
  comentarioRevision: string | null
  entregaInmediata: boolean
  practica: { id: string; numero: number; nombre: string; materia: string }
  docente: string
  decision: { resultado: string; justificacion: string } | null
  token: { jti: string; estado: 'ISSUED' | 'CONSUMED' | 'REVOKED' } | null
  prestamo: {
    id: string
    estado: string
    fechaEntrega: string
    fechaLimite: string
    fechaDevolucion: string | null
    vencido: boolean
  } | null
  articulos: RenglonPapeleta[]
}

export interface DatosComprobante {
  papeleta: Papeleta
  solicitante: {
    rol: 'ALUMNO' | 'DOCENTE'
    nombre: string
    numeroRegistro: string | null
    carrera: string | null
  }
  fechaEmision: string
}

export interface Adeudo {
  id: string
  tipo: 'NO_DEVUELTO' | 'LIMPIEZA' | 'DANO' | 'PERDIDA'
  folio: string
  material: string
    cantidad: number

  descripcion: string
  estado: 'PENDIENTE' | 'LIQUIDADO'
  fechaCreacion: string
    fechaLiquidacion: string | null
  notaLiquidacion: string | null
  persona: { nombre: string; numeroRegistro: string | null }
}

// --- Docente ---

export interface PerfilDocente {
  id: string
  nombre: string
  apellido: string
  correo: string
  numeroRegistro: string | null
  biometriaRegistrada: boolean
  materias: { id: number; nombre: string; clave: string; alumnos: number }[]
}

export interface DatosPractica {
  numero: number
  nombre: string
  descripcion: string
  requiereVistoBueno: boolean
  activa: boolean
}

export interface PracticaDocente {
  id: string
  numero: number
  nombre: string
  descripcion: string | null
  materia: string
  idMateria: number
  activa: boolean
  requiereVistoBueno: boolean
}

export interface Grupo {
  idMateria: number
  materia: string
  clave: string
  periodo: string
  alumnos: {
    id: string
    nombre: string
    numeroRegistro: string | null
    carrera: string | null
    prestamosVigentes: number
    prestamosVencidos: number
    adeudosPendientes: number
  }[]
}

/** Papeleta de un alumno; no incluye su token de entrega. */
export type PapeletaDeAlumno = Omit<Papeleta, 'token'> & {
  tokenEstado: 'ISSUED' | 'CONSUMED' | 'REVOKED' | null
  alumno: {
    nombre: string
    numeroRegistro: string | null
    carrera: string | null
  }
}

// --- Almacén ---

/** Papeleta con su solicitante; no incluye el token de entrega. */
export type PapeletaDePersona = Omit<Papeleta, 'token'> & {
  tokenEstado: 'ISSUED' | 'CONSUMED' | 'REVOKED' | null
  persona: {
    id: string
    nombre: string
    numeroRegistro: string | null
    carrera: string | null
    rol: string
    biometriaRegistrada: boolean
  }
}

export interface PiezasRevisadas {
  buenas: number
  sucias: number
  danadas: number
  perdidas: number
}

export type ArticuloDevuelto = PiezasRevisadas & {
  idDetalle: string
  observaciones?: string
}
