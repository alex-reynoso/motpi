import { useEffect, useRef, type ReactNode } from 'react'

import { ESTADOS } from '../formato'
import type { Consulta } from '../hooks'
import type { EstadoPapeleta, RenglonPapeleta } from '../tipos'

export function Estado({ valor }: { valor: EstadoPapeleta }) {
  const { texto, tono } = ESTADOS[valor]
  return <span className={`al-etiqueta ${tono}`}>{texto}</span>
}

const CONDICION = {
  BUENO: { texto: 'Limpio y completo', tono: 'ok' },
  SUCIO: { texto: 'Sin limpiar', tono: 'alerta' },
  DANADO: { texto: 'Dañado', tono: 'error' },
  PERDIDO: { texto: 'Perdido', tono: 'error' },
}

/** Resultado de la revisión de un material devuelto. */
export function Condicion({ articulo: a }: { articulo: RenglonPapeleta }) {
  if (a.devoluciones.length === 0) return <>Sin revisar</>
  return (
    <span className="al-etiquetas">
      {a.devoluciones.map((d, i) => (
        <span
          key={i}
          className={`al-etiqueta ${CONDICION[d.condicion].tono}`}
          title={d.observaciones ?? undefined}
        >
          {CONDICION[d.condicion].texto} ({d.cantidad})
        </span>
      ))}
    </span>
  )
}

/** Muestra carga, error con reintento, o el contenido. */
export function Cargable<T>({
  consulta,
  children,
}: {
  consulta: Consulta<T>
  children: (datos: T) => ReactNode
}) {
  const { datos, error, recargar } = consulta
  return (
    <>
      {error && (
        <div className="al-aviso error" role="alert">
          <p>{error}</p>
          <button type="button" className="al-boton" onClick={recargar}>
            Reintentar
          </button>
        </div>
      )}
      {datos ? children(datos) : !error && <p className="al-vacio">Cargando…</p>}
    </>
  )
}

/** Diálogo nativo: aporta foco atrapado, tecla Esc y fondo inerte. */
export function Modal({
  titulo,
  onCerrar,
  children,
}: {
  titulo: string
  onCerrar: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialogo = ref.current
    dialogo?.showModal()
    return () => dialogo?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="al-modal"
      aria-label={titulo}
      onCancel={(e) => {
        e.preventDefault()
        onCerrar()
      }}
      onClick={(e) => e.target === ref.current && onCerrar()}
    >
      <div className="al-modal-cuerpo">
        <header>
          <h3>{titulo}</h3>
          <button type="button" className="al-boton" onClick={onCerrar}>
            Cerrar
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
