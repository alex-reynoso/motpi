import { useState } from 'react'

import type { ApiPortal } from './api'
import { useConsulta } from './hooks'

/** El almacén cambia por acción de otros: se vuelve a consultar cada 30 s. */
export const REFRESCO_MS = 30_000

/** Datos y estado de las papeletas propias, iguales para alumno y docente. */
export function usePapeletas(api: ApiPortal) {
  const catalogo = useConsulta(api.catalogo, REFRESCO_MS)
  const papeletas = useConsulta(api.papeletas, REFRESCO_MS)
  const adeudos = useConsulta(api.adeudos, REFRESCO_MS)

  /** Papeleta en captura: id del artículo → cantidad tal como se escribió. */
  const [seleccion, setSeleccion] = useState<Record<string, string>>({})
  const [comprobante, setComprobante] = useState<string | null>(null)

  return {
    catalogo,
    papeletas,
    adeudos,
    seleccion,
    setSeleccion,
    comprobante,
    setComprobante,
    alternar: (id: string) =>
      setSeleccion((actual) => {
        if (!(id in actual)) return { ...actual, [id]: '1' }
        const resto = { ...actual }
        delete resto[id]
        return resto
      }),
    recargar: () => {
      catalogo.recargar()
      papeletas.recargar()
      adeudos.recargar()
    },
  }
}
