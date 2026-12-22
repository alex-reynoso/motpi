/** Las reglas se expresan en hora institucional, no en la del servidor. */
export const ZONA_HORARIA = 'America/Mexico_City';

export const MINUTO_MS = 60_000;
export const HORA_MS = 60 * MINUTO_MS;

/** Fecha local institucional como AAAA-MM-DD. */
export function fechaLocal(fecha: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_HORARIA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha);
}

/** Hora local institucional como HH:MM (24 h); se puede comparar como texto. */
export function horaLocal(fecha: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA_HORARIA,
    hour: '2-digit',
    minute: '2-digit',
  }).format(fecha);
}

/** Fecha y hora legibles para justificaciones: "23/12/2026 08:00". */
export function fechaHoraLegible(fecha: Date): string {
  const [anio, mes, dia] = fechaLocal(fecha).split('-');
  return `${dia}/${mes}/${anio} ${horaLocal(fecha)}`;
}
