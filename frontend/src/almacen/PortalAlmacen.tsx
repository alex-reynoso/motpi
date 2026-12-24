import { useMemo, type CSSProperties } from 'react'

import type { Usuario } from '../auth/Login'
import { crearApiAlmacen } from '../compartido/api'
import Marco from '../compartido/componentes/Marco'
import { useConsulta, useRuta } from '../compartido/hooks'
import { REFRESCO_MS } from '../compartido/usePapeletas'
import { RUTAS_ALMACEN } from './rutas'
import Adeudos from './vistas/Adeudos'
import Devoluciones from './vistas/Devoluciones'
import Entregas from './vistas/Entregas'
import Historial from './vistas/Historial'

const MENU = [
  { ruta: 'entregas', texto: 'Entregas', icono: '⇥' },
  { ruta: 'devoluciones', texto: 'Devoluciones', icono: '⇤' },
  { ruta: 'historial', texto: 'Historial de devoluciones', icono: '▤' },
  { ruta: 'adeudos', texto: 'Adeudos', icono: '!' },
  // Fuera de RUTAS_ALMACEN: este enlace regresa al panel general.
  { ruta: 'dashboard', texto: 'Volver al panel', icono: '▦' },
] as const

interface Props {
  token: string
  usuario: Usuario
  rol: string
  estilos: CSSProperties
  onSalir: () => void
}

/** Entrega y devolución de material. Lo usan encargado y administrador. */
export default function PortalAlmacen({ token, usuario, rol, estilos, onSalir }: Props) {
  const ruta = useRuta(RUTAS_ALMACEN, 'entregas')
  // onSalir cambia en cada render de App; el cliente solo depende del token.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const api = useMemo(() => crearApiAlmacen(token, onSalir), [token])

  const porEntregar = useConsulta(api.porEntregar, REFRESCO_MS)
  const prestamos = useConsulta(api.prestamos, REFRESCO_MS)
  const adeudos = useConsulta(api.adeudos, REFRESCO_MS)
  const recargar = () => {
    porEntregar.recargar()
    prestamos.recargar()
    adeudos.recargar()
  }

  return (
    <Marco
      menu={MENU}
      ruta={ruta}
      avisos={{
        entregas: porEntregar.datos?.length,
        devoluciones: prestamos.datos?.filter((p) => p.prestamo!.vencido).length,
        adeudos: adeudos.datos?.filter((a) => a.estado === 'PENDIENTE').length,
      }}
      usuario={usuario}
      rol={rol}
      estilos={estilos}
      onSalir={onSalir}
      onActualizar={recargar}
    >
      {ruta === 'entregas' && (
        <Entregas api={api} papeletas={porEntregar} onCambio={recargar} />
      )}
      {ruta === 'devoluciones' && (
        <Devoluciones api={api} prestamos={prestamos} onCambio={recargar} />
      )}
      {ruta === 'historial' && <Historial api={api} />}
      {ruta === 'adeudos' && (
        <Adeudos api={api} adeudos={adeudos} onCambio={recargar} />
      )}
    </Marco>
  )
}
