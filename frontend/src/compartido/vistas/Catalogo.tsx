import { useState, type FormEvent } from 'react'

import type { ApiPortal } from '../api'
import { Cargable } from '../componentes/Comunes'
import FichaArticulo from '../componentes/FichaArticulo'
import { cantidad } from '../formato'
import type { Consulta } from '../hooks'
import type { Articulo } from '../tipos'

interface Props {
  api: ApiPortal
  catalogo: Consulta<Articulo[]>
  seleccion: Record<string, string>
  onAlternar: (id: string) => void
  /** Los docentes pueden pedir material exclusivo. */
  esDocente?: boolean
}

const FILTROS = {
  todos: { texto: 'Todos', cumple: () => true },
  reactivos: { texto: 'Reactivos', cumple: (a: Articulo) => a.tipo === 'REACTIVO' },
  prestamo: { texto: 'Material en préstamo', cumple: (a: Articulo) => !a.consumible },
  consumibles: {
    texto: 'Material consumible',
    cumple: (a: Articulo) => a.tipo === 'MATERIAL' && a.consumible,
  },
}

/** Ignora mayúsculas y acentos: "acido" encuentra "Ácido". */
const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Catalogo({ api, catalogo, seleccion, onAlternar, esDocente = false }: Props) {
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<keyof typeof FILTROS>('todos')
  const [soloSolicitables, setSoloSolicitables] = useState(false)
  const [ficha, setFicha] = useState<Articulo | null>(null)
  const [qr, setQr] = useState('')
  const [errorQr, setErrorQr] = useState('')
  const elegidos = Object.keys(seleccion).length

  // Los lectores USB escriben el código y pulsan Enter, igual que un teclado.
  const buscarQr = (evento: FormEvent) => {
    evento.preventDefault()
    if (!qr.trim()) return
    setErrorQr('')
    api.buscarQr(qr.trim()).then(
      (articulo) => {
        setFicha(articulo)
        setQr('')
      },
      (error: Error) => setErrorQr(error.message),
    )
  }

  return (
    <>
      <section className="al-panel al-filtros">
        <label>
          Buscar
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nombre, CAS o fórmula"
          />
        </label>
        <label>
          Mostrar
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as keyof typeof FILTROS)}
          >
            {Object.entries(FILTROS).map(([clave, f]) => (
              <option key={clave} value={clave}>{f.texto}</option>
            ))}
          </select>
        </label>
        <form onSubmit={buscarQr}>
          <label>
            Código QR
            <input
              value={qr}
              onChange={(e) => setQr(e.target.value)}
              placeholder="Escanea o escribe el código"
            />
          </label>
          <button type="submit" className="al-boton">Abrir ficha</button>
        </form>
        <label className="al-casilla">
          <input
            type="checkbox"
            checked={soloSolicitables}
            onChange={(e) => setSoloSolicitables(e.target.checked)}
          />
          Solo lo que puedo solicitar ahora
        </label>
        {errorQr && <p className="al-error" role="alert">{errorQr}</p>}
      </section>

      <Cargable consulta={catalogo}>
        {(articulos) => {
          const texto = normalizar(busqueda.trim())
          const visibles = articulos.filter(
            (a) =>
              FILTROS[filtro].cumple(a) &&
              (!soloSolicitables ||
                ((esDocente || !a.soloDocente) && a.disponibilidad !== 'AGOTADO')) &&
              normalizar(
                `${a.nombre} ${a.categoria} ${a.seguridad?.numeroCas ?? ''} ${a.seguridad?.formula ?? ''}`,
              ).includes(texto),
          )

          if (visibles.length === 0) {
            return (
              <p className="al-panel al-vacio">
                Ningún artículo coincide con la búsqueda.
              </p>
            )
          }
          return (
            <section className="al-catalogo">
              {visibles.map((a) => {
                const elegido = a.id in seleccion
                return (
                  <article key={a.id} className={elegido ? 'elegido' : ''}>
                    <small>{a.categoria}</small>
                    <h3>{a.nombre}</h3>
                    <p className={`al-existencia ${a.disponibilidad.toLowerCase()}`}>
                      {a.disponibilidad === 'AGOTADO'
                        ? 'Sin existencias'
                        : `${cantidad(a.disponible, a.unidad)} disponibles`}
                      {a.disponibilidad === 'BAJO' && ' (existencias bajas)'}
                    </p>
                    <div className="al-etiquetas">
                      {a.soloDocente && <span className={`al-etiqueta ${esDocente ? 'info' : 'error'}`}>
                          Solo docente
                        </span>}
                      {a.entregaInmediata && (
                        <span className="al-etiqueta ok">Entrega inmediata</span>
                      )}
                      <span className="al-etiqueta neutro">
                        {a.consumible ? 'Consumible' : `Préstamo de ${a.horasMaximasPrestamo} h`}
                      </span>
                    </div>
                    <footer>
                      <button type="button" className="al-boton" onClick={() => setFicha(a)}>
                        {a.seguridad ? 'Seguridad y detalle' : 'Ver detalle'}
                      </button>
                      <button
                        type="button"
                        className={elegido ? 'al-boton' : 'al-boton principal'}
                        disabled={
                          !elegido &&
                          ((a.soloDocente && !esDocente) || a.disponibilidad === 'AGOTADO')
                        }
                        onClick={() => onAlternar(a.id)}
                      >
                        {elegido ? 'Quitar' : 'Agregar'}
                      </button>
                    </footer>
                  </article>
                )
              })}
            </section>
          )
        }}
      </Cargable>

      {elegidos > 0 && (
        <div className="al-barra">
          <span>
            {elegidos === 1 ? '1 artículo elegido' : `${elegidos} artículos elegidos`}
          </span>
          <a className="al-boton principal" href="#nueva">Continuar con la papeleta</a>
        </div>
      )}
      {ficha && <FichaArticulo articulo={ficha} onCerrar={() => setFicha(null)} />}
    </>
  )
}
