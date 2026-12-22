import { useCallback, useEffect, useState } from 'react'

export interface Consulta<T> {
  datos: T | null
  error: string
  recargar: () => void
}

/**
 * Consulta datos al montar y, opcionalmente, cada cierto tiempo.
 *
 * @param consultar Debe conservar su identidad entre renders.
 * @param intervaloMs Refresco periódico: mantiene al día existencias y estados
 * que cambian por acción de otros alumnos o del almacén.
 */
export function useConsulta<T>(
  consultar: () => Promise<T>,
  intervaloMs?: number,
): Consulta<T> {
  const [estado, setEstado] = useState<{ datos: T | null; error: string }>({
    datos: null,
    error: '',
  })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let vigente = true
    const ejecutar = () => {
      consultar().then(
        (datos) => vigente && setEstado({ datos, error: '' }),
        (error: Error) =>
          // Se conservan los últimos datos para no vaciar la pantalla.
          vigente && setEstado((e) => ({ ...e, error: error.message })),
      )
    }
    ejecutar()
    const reloj = intervaloMs ? setInterval(ejecutar, intervaloMs) : undefined
    return () => {
      vigente = false
      clearInterval(reloj)
    }
  }, [consultar, intervaloMs, version])

  return {
    ...estado,
    recargar: useCallback(() => setVersion((v) => v + 1), []),
  }
}

/** Ruta actual según el hash (#catalogo), con soporte de atrás/adelante. */
export function useRuta<R extends string>(rutas: readonly R[], inicial: R): R {
  const leer = () => {
    const hash = window.location.hash.slice(1) as R
    return rutas.includes(hash) ? hash : inicial
  }
  const [ruta, setRuta] = useState(leer)

  useEffect(() => {
    const alCambiar = () => {
      setRuta(leer())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  })

  return ruta
}
