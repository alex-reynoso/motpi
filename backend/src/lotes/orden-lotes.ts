import type { Lote } from './entities/lote.entity';

export type MetodoAsignacion = 'FIFO' | 'FEFO';

/**
 * Lotes utilizables, en el orden en que deben consumirse.
 *
 * Mismo criterio que `LotesService.recomendar`, como función pura para poder
 * usarla dentro de la transacción que aparta existencias.
 *
 * - FIFO/PEPS: primero el que entró antes.
 * - FEFO: primero el que caduca antes; los que no caducan van al final.
 *
 * @param fechaUso AAAA-MM-DD en que se usará; se descartan los que ya habrán
 * caducado ese día.
 */
export function ordenarLotes(
  lotes: Lote[],
  metodo: MetodoAsignacion,
  fechaUso: string,
): Lote[] {
  const porEntrada = (a: Lote, b: Lote) =>
    a.fechaEntrada.localeCompare(b.fechaEntrada) ||
    new Date(a.fechaRegistro).getTime() - new Date(b.fechaRegistro).getTime() ||
    a.id.localeCompare(b.id);

  const porCaducidad = (a: Lote, b: Lote) => {
    if (a.fechaCaducidad === b.fechaCaducidad) return porEntrada(a, b);
    if (!a.fechaCaducidad) return 1;
    if (!b.fechaCaducidad) return -1;
    return a.fechaCaducidad.localeCompare(b.fechaCaducidad);
  };

  return lotes
    .filter(
      (lote) =>
        Number(lote.existenciaActual) > 0 &&
        (!lote.fechaCaducidad || lote.fechaCaducidad >= fechaUso),
    )
    .sort(metodo === 'FIFO' ? porEntrada : porCaducidad);
}
