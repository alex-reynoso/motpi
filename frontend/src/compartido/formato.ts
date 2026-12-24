import type { Adeudo, EstadoPapeleta } from './tipos'

const ZONA = 'America/Mexico_City'

export const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: ZONA,
  }).format(new Date(iso))

/** Para columnas "date" (AAAA-MM-DD), que no llevan zona horaria. */
export const fechaCorta = (fecha: string) => {
  const [anio, mes, dia] = fecha.slice(0, 10).split('-')
  return `${dia}/${mes}/${anio}`
}

const UNIDADES: Record<string, string> = {
  MILILITROS: 'mL',
  LITROS: 'L',
  GRAMOS: 'g',
  KILOGRAMOS: 'kg',
  PIEZAS: 'pzas.',
}

export const abreviarUnidad = (unidad: string) =>
  UNIDADES[unidad] ?? unidad.toLowerCase()

export const cantidad = (n: number, unidad: string) =>
  `${n.toLocaleString('es-MX')} ${abreviarUnidad(unidad)}`

/** Fecha y hora de hoy o futuras en el formato de los campos del formulario. */
export const fechaLocal = (fecha: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(fecha)

/**
 * Lo capturado es hora del almacén, aunque el equipo tenga otra zona horaria.
 * Ciudad de México usa UTC-6 todo el año desde 2022.
 */
export const aIsoInstitucional = (fecha: string, hora: string) =>
  new Date(`${fecha}T${hora}:00-06:00`).toISOString()

export const tiempoRestante = (iso: string) => {
  const minutos = Math.round((new Date(iso).getTime() - Date.now()) / 60_000)
  const abs = Math.abs(minutos)
  const texto =
    abs < 60
      ? `${abs} min`
      : abs < 48 * 60
        ? `${Math.round(abs / 60)} h`
        : `${Math.round(abs / 1440)} días`
  return minutos < 0 ? `hace ${texto}` : `en ${texto}`
}

export const TIPO_ADEUDO: Record<Adeudo['tipo'], string> = {
  NO_DEVUELTO: 'Material no devuelto',
  LIMPIEZA: 'Falta de limpieza',
  DANO: 'Daño',
  PERDIDA: 'Pérdida',
}

type Tono =  'info' | 'ok' | 'alerta' | 'error' | 'neutro'

export const ESTADOS: Record<EstadoPapeleta, { texto: string; tono: Tono }> = {
  PENDIENTE: { texto: 'Pendiente de visto bueno', tono: 'alerta' },
  AUTORIZADA: { texto: 'Autorizada', tono: 'ok' },
  DENEGADA: { texto: 'Rechazada', tono: 'error' },
  EN_PREPARACION: { texto: 'En charola de preparación', tono: 'info' },
  ENTREGADA: { texto: 'Entregada', tono: 'info' },
  DEVUELTA: { texto: 'Devuelta', tono: 'neutro' },
  CANCELADA: { texto: 'Cancelada', tono: 'neutro' },
  CANCELADA_TOLERANCIA: {
    texto: 'Cancelada por tolerancia de 15 min',
    tono: 'error',
  },
}

/** Papeletas que aún esperan recogerse. */
export const POR_RECOGER: EstadoPapeleta[] = [
  'PENDIENTE',
  'AUTORIZADA',
  'EN_PREPARACION',
]
