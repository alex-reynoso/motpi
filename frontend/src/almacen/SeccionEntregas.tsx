import { useRuta } from '../compartido/hooks'
import '../compartido/portal.css'
import { MENU_ENTREGAS, RUTAS_ENTREGAS } from './rutas'
import type { DatosEntregas } from './useEntregas'
import Adeudos from './vistas/Adeudos'
import Devoluciones from './vistas/Devoluciones'
import Entregas from './vistas/Entregas'
import Historial from './vistas/Historial'

/** Contenido de "Entrega y devolución"; el menú lateral es el del panel. */
export default function SeccionEntregas({ datos }: { datos: DatosEntregas }) {
  const ruta = useRuta(RUTAS_ENTREGAS, 'entregas')
  const { api, porEntregar, prestamos, adeudos, recargar } = datos
  if (!api) return null

  return (
    <main className="main al">
      <header className="topbar">
        <h2>{MENU_ENTREGAS.find((m) => m.ruta === ruta)!.texto}</h2>
        <button type="button" className="al-boton" onClick={recargar}>
          Actualizar
        </button>
      </header>
      {ruta === 'entregas' && (
        <Entregas api={api} papeletas={porEntregar} onCambio={recargar} />
      )}
      {ruta === 'devoluciones' && (
        <Devoluciones api={api} prestamos={prestamos} onCambio={recargar} />
      )}
      {ruta === 'adeudos' && (
        <Adeudos api={api} adeudos={adeudos} onCambio={recargar} />
      )}
      {ruta === 'historial' && <Historial api={api} />}
    </main>
  )
}
