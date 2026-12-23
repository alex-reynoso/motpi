import { HORA_MS } from '../common/fechas';
import type { SolicitudPrestamo } from '../prestamos/entities/solicitud-prestamo.entity';
import type { DetallePapeleta } from './entities/detalle-papeleta.entity';

/** Plazo propio del material: entrega más sus horas de préstamo. */
export function fechaLimite(
  s: SolicitudPrestamo,
  d: DetallePapeleta,
): Date | null {
  return s.fecha_entrega_real && d.horas_prestamo
    ? new Date(s.fecha_entrega_real.getTime() + d.horas_prestamo * HORA_MS)
    : null;
}

/** Piezas aún sin declarar. Lo perdido ya no está pendiente: es un adeudo. */
export function piezasPendientes(d: DetallePapeleta): number {
  return (
    Number(d.cantidad) - d.devoluciones.reduce((n, v) => n + v.cantidad, 0)
  );
}
