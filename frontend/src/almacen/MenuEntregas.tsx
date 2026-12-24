import { useState } from 'react'

import './menu.css'
import { MENU_ENTREGAS, esRutaEntregas, type RutaEntregas } from './rutas'

/** Opción desplegable del menú lateral con las vistas de entrega y devolución. */
export default function MenuEntregas({
  hash,
  avisos,
}: {
  hash: string
  avisos: Partial<Record<RutaEntregas, number>>
}) {
  const dentro = esRutaEntregas(hash)
  const [abierto, setAbierto] = useState(dentro)
  const pendientes = Object.values(avisos).reduce((n, a) => n + (a ?? 0), 0)

  return (
    <div className="menu-grupo">
      <button
        type="button"
        className={dentro && !abierto ? 'active' : ''}
        aria-expanded={abierto}
        aria-controls="menu-entregas"
        title="Entrega y devolución"
        onClick={() => setAbierto(!abierto)}
      >
        <span className="nav-icon" aria-hidden="true">⇄</span>
        <span className="menu-texto">Entrega y devolución</span>
        {/* Cerrado resume los pendientes; abierto los muestra cada opción. */}
        {!abierto && pendientes > 0 && (
          <b className="menu-aviso" aria-label={`${pendientes} pendientes`}>
            {pendientes}
          </b>
        )}
        <span className="menu-flecha" aria-hidden="true">▾</span>
      </button>

      <div id="menu-entregas" className="menu-opciones" hidden={!abierto}>
        {MENU_ENTREGAS.map((m) => {
          const aviso = avisos[m.ruta] ?? 0
          return (
            <a
              key={m.ruta}
              href={`#${m.ruta}`}
              className={hash === m.ruta ? 'active' : ''}
              aria-current={hash === m.ruta ? 'page' : undefined}
              title={m.texto}
            >
              <span className="nav-icon" aria-hidden="true">{m.icono}</span>
              <span className="menu-texto">
                {m.texto}
                {aviso > 0 && (
                  <b className="menu-aviso" aria-label={`${aviso} pendientes`}>
                    {aviso}
                  </b>
                )}
              </span>
            </a>
          )
        })}
      </div>
    </div>
  )
}
