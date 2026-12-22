import { useMemo, useState, type CSSProperties } from 'react'

import type { Usuario } from '../auth/Login'
import { crearApiAlumno } from './api'
import './alumno.css'
import { useConsulta, useRuta } from './hooks'
import Comprobante from './componentes/Comprobante'
import Catalogo from './vistas/Catalogo'
import Inicio from './vistas/Inicio'
import MisSolicitudes from './vistas/MisSolicitudes'
import NuevaPapeleta from './vistas/NuevaPapeleta'
import PrestamosAdeudos from './vistas/PrestamosAdeudos'

const MENU = [
  { ruta: 'inicio', texto: 'Inicio', icono: '▦' },
  { ruta: 'catalogo', texto: 'Catálogo de reactivos y materiales', icono: '⚗' },
  { ruta: 'nueva', texto: 'Nueva papeleta', icono: '✎' },
  { ruta: 'solicitudes', texto: 'Mis solicitudes', icono: '▤' },
  { ruta: 'prestamos', texto: 'Préstamos y adeudos', icono: '⇄' },
] as const
const RUTAS = MENU.map((m) => m.ruta)

/** El almacén cambia por acción de otros: se vuelve a consultar cada 30 s. */
const REFRESCO_MS = 30_000

interface Props {
  token: string
  usuario: Usuario
  estilos: CSSProperties
  onSalir: () => void
}

/** Aplicación del alumno: navegación y datos compartidos entre vistas. */
export default function PortalAlumno({ token, usuario, estilos, onSalir }: Props) {
  const ruta = useRuta(RUTAS, 'inicio')
  // onSalir cambia en cada render de App; el cliente solo depende del token.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const api = useMemo(() => crearApiAlumno(token, onSalir), [token])

  const perfil = useConsulta(api.perfil)
  const catalogo = useConsulta(api.catalogo, REFRESCO_MS)
  const papeletas = useConsulta(api.papeletas, REFRESCO_MS)
  const adeudos = useConsulta(api.adeudos, REFRESCO_MS)

  /** Papeleta en captura: id del artículo → cantidad tal como se escribió. */
  const [seleccion, setSeleccion] = useState<Record<string, string>>({})

  const [comprobante, setComprobante] = useState<string | null>(null)

  const alternar = (id: string) =>
    setSeleccion((actual) => {
      if (!(id in actual)) return { ...actual, [id]: '1' }
      const resto = { ...actual }
      delete resto[id]
      return resto
    })

  const recargar = () => {
    catalogo.recargar()
    papeletas.recargar()
    adeudos.recargar()
  }

  return (
    <div className="app al" style={estilos}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">M</div>
          <div>
            <h1>MOTPI</h1>
            <span>Almacén de química y laboratorio</span>
          </div>
        </div>
        <nav aria-label="Principal">
          {MENU.map((m) => (
            <a
              key={m.ruta}
              href={`#${m.ruta}`}
              className={ruta === m.ruta ? 'active' : ''}
              aria-current={ruta === m.ruta ? 'page' : undefined}
              title={m.texto}
            >
              <span className="nav-icon" aria-hidden="true">{m.icono}</span>
              <span>{m.texto}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="avatar">{usuario.nombre.charAt(0).toUpperCase()}</div>
          <div className="user-info">
            <strong>{usuario.nombre} {usuario.apellido}</strong>
            <small>Alumno</small>
          </div>
          <button type="button" onClick={onSalir} title="Cerrar sesión" aria-label="Cerrar sesión">
            ↪
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <h2>{MENU.find((m) => m.ruta === ruta)!.texto}</h2>
          <button type="button" className="al-boton" onClick={recargar}>
            Actualizar
          </button>
        </header>

        {ruta === 'inicio' && (
          <Inicio perfil={perfil} papeletas={papeletas} adeudos={adeudos} />
        )}
        {ruta === 'catalogo' && (
          <Catalogo api={api} catalogo={catalogo} seleccion={seleccion} onAlternar={alternar} />
        )}
        {ruta === 'nueva' && (
          <NuevaPapeleta
            api={api}
            catalogo={catalogo}
            reglas={perfil.datos?.reglas}
            seleccion={seleccion}
            onSeleccion={setSeleccion}
            onEnviada={recargar}
            onComprobante={setComprobante}
          />
        )}
        {ruta === 'solicitudes' && (
          <MisSolicitudes papeletas={papeletas} onComprobante={setComprobante} />
        )}
        {ruta === 'prestamos' && (
          <PrestamosAdeudos papeletas={papeletas} adeudos={adeudos} />
        )}
      </main>

      {comprobante && (
        <Comprobante api={api} id={comprobante} onCerrar={() => setComprobante(null)} />
      )}
    </div>
  )
}
