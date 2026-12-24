import type { DetallePapeleta } from './entities/detalle-papeleta.entity';

/** Piezas aún sin declarar. Lo perdido ya no está pendiente: es un adeudo. */
export function piezasPendientes(d: DetallePapeleta): number {
  return (
    Number(d.cantidad) - d.devoluciones.reduce((n, v) => n + v.cantidad, 0)
  );
}

/** Plazo más próximo entre los renglones; nulo si no hay nada que devolver. */
export function primerPlazo(detalles: DetallePapeleta[]): Date | null {
  const plazos = detalles.flatMap((d) => d.fecha_limite_devolucion ?? []);
  return plazos.length
    ? new Date(Math.min(...plazos.map((p) => p.getTime())))
    : null;
}
