/** Compara sin distinguir mayúsculas ni acentos. */
const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export const coincide = (
  busqueda: string,
  folio: string,
  persona: { nombre: string; numeroRegistro: string | null },
) =>
  normalizar(`${folio} ${persona.nombre} ${persona.numeroRegistro ?? ''}`).includes(
    normalizar(busqueda.trim()),
  )
