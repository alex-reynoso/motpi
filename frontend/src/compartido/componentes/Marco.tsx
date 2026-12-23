import type { CSSProperties, ReactNode } from 'react'

import type { Usuario } from '../../auth/Login'
import '../portal.css'

export interface OpcionMenu<R extends string> {
  ruta: R
  texto: string
  icono: string
}

/** Menú lateral, encabezado y contenido que comparten los portales por rol. */
export default function Marco<R extends string>({
  menu,
  ruta,
  avisos = {},
  usuario,
  rol,
  estilos,
  onSalir,
  onActualizar,
  children,
  superpuesto,
}: {
  menu: readonly OpcionMenu<R>[]
  ruta: R
  /** Pendientes por atender en cada opción del menú. */
  avisos?: Partial<Record<R, number>>
  usuario: Usuario
  rol: string
  estilos: CSSProperties
  onSalir: () => void
  onActualizar: () => void
  children: ReactNode
  /** Va fuera del contenido para que el ticket pueda imprimirse solo. */
  superpuesto?: ReactNode
}) {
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
          {menu.map((m) => {
            const aviso = avisos[m.ruta] ?? 0
            return (
              <a
                key={m.ruta}
                href={`#${m.ruta}`}
                className={ruta === m.ruta ? 'active' : ''}
                aria-current={ruta === m.ruta ? 'page' : undefined}
                title={m.texto}
              >
                <span className="nav-icon" aria-hidden="true">{m.icono}</span>
                <span>
                  {m.texto}
                  {aviso > 0 && (
                    <b className="al-contador" aria-label={`${aviso} pendientes`}>
                      {aviso}
                    </b>
                  )}
                </span>
              </a>
            )
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="avatar">{usuario.nombre.charAt(0).toUpperCase()}</div>
          <div className="user-info">
            <strong>{usuario.nombre} {usuario.apellido}</strong>
            <small>{rol}</small>
          </div>
          <button type="button" onClick={onSalir} title="Cerrar sesión" aria-label="Cerrar sesión">
            ↪
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <h2>{menu.find((m) => m.ruta === ruta)!.texto}</h2>
          <button type="button" className="al-boton" onClick={onActualizar}>
            Actualizar
          </button>
        </header>
        {children}
      </main>
      {superpuesto}
    </div>
  )
}
