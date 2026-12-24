import { useMemo } from 'react'

import { crearApiAlmacen, type ApiAlmacen } from '../compartido/api'
import { useConsulta } from '../compartido/hooks'
import type { Adeudo, PapeletaDePersona } from '../compartido/tipos'
import { REFRESCO_MS } from '../compartido/usePapeletas'
import type { RutaEntregas } from './rutas'

type Consultas = Pick<ApiAlmacen, 'porEntregar' | 'prestamos' | 'adeudos'>

const SIN_PAPELETAS: PapeletaDePersona[] = []
const SIN_ADEUDOS: Adeudo[] = []
/** Para sesiones que no operan el almacén: no llama al backend. */
const SIN_ACCESO: Consultas = {
  porEntregar: () => Promise.resolve(SIN_PAPELETAS),
  prestamos: () => Promise.resolve(SIN_PAPELETAS),
  adeudos: () => Promise.resolve(SIN_ADEUDOS),
}

export type DatosEntregas = ReturnType<typeof useEntregas>

/**
 * Datos de entrega y devolución. Se consultan desde el panel, y no al abrir la
 * sección, para mostrar los pendientes en el menú.
 *
 * @param token Nulo si no hay sesión o el rol no opera el almacén.
 */
export function useEntregas(token: string | null, alExpirar: () => void) {
  // alExpirar cambia en cada render de App; el cliente solo depende del token.
  const api = useMemo(
    () => (token ? crearApiAlmacen(token, alExpirar) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token],
  )
  const consultas = api ?? SIN_ACCESO
  const porEntregar = useConsulta(consultas.porEntregar, REFRESCO_MS)
  const prestamos = useConsulta(consultas.prestamos, REFRESCO_MS)
  const adeudos = useConsulta(consultas.adeudos, REFRESCO_MS)

  const avisos: Partial<Record<RutaEntregas, number>> = {
    entregas: porEntregar.datos?.length,
    devoluciones: prestamos.datos?.filter((p) => p.prestamo!.vencido).length,
    adeudos: adeudos.datos?.filter((a) => a.estado === 'PENDIENTE').length,
  }

  return {
    api,
    porEntregar,
    prestamos,
    adeudos,
    avisos,
    recargar: () => {
      porEntregar.recargar()
      prestamos.recargar()
      adeudos.recargar()
    },
  }
}
