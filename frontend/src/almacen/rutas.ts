/** Opciones de "Entrega y devolución", en el orden del menú. */
export const MENU_ENTREGAS = [
  { ruta: 'entregas', texto: 'Entregas', icono: '⇥' },
  { ruta: 'devoluciones', texto: 'Devoluciones', icono: '⇤' },
  { ruta: 'adeudos', texto: 'Adeudos', icono: '!' },
  { ruta: 'historial', texto: 'Historial', icono: '▤' },
] as const

export type RutaEntregas = (typeof MENU_ENTREGAS)[number]['ruta']

export const RUTAS_ENTREGAS = MENU_ENTREGAS.map((m) => m.ruta)

/** Indica si el hash corresponde a esta sección y no al panel. */
export const esRutaEntregas = (hash: string) =>
  (RUTAS_ENTREGAS as string[]).includes(hash)
