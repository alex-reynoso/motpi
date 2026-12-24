export const RUTAS_ALMACEN = [
  'entregas',
  'devoluciones',
  'historial',
  'adeudos',
] as const

/** Indica si el hash corresponde a esta sección y no al panel. */
export const esRutaAlmacen = (hash: string) =>
  (RUTAS_ALMACEN as readonly string[]).includes(hash)
