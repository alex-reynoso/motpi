import { useState } from 'react'

import type { ApiAlmacen } from '../../compartido/api'
import { Cargable, Modal } from '../../compartido/componentes/Comunes'
import { TIPO_ADEUDO, fechaHora } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type { Adeudo } from '../../compartido/tipos'
import { coincide } from '../busqueda'
import { Buscador, MostrarAviso, type Aviso } from '../Compartido'

interface Props {
  api: ApiAlmacen
  adeudos: Consulta<Adeudo[]>
  onCambio: () => void
}

export default function Adeudos({ api, adeudos, onCambio }: Props) {
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState<Adeudo['estado']>('PENDIENTE')
  const [porLiquidar, setPorLiquidar] = useState<Adeudo | null>(null)
  const [nota, setNota] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState<Aviso | null>(null)

  const cerrar = () => {
    setPorLiquidar(null)
    setNota('')
    setError('')
  }

  const liquidar = async (a: Adeudo) => {
    setEnviando(true)
    setError('')
    try {
      await api.liquidar(a.id, nota)
      cerrar()
      setAviso({
        tono: 'ok',
        texto: `Adeudo de ${a.persona.nombre} liquidado. ${a.material} vuelve a estar disponible (${a.cantidad}).`,
      })
      onCambio()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <section className="al-panel al-filtros">
        <Buscador valor={busqueda} onCambio={setBusqueda} />
        <label>
          Mostrar
          <select
            value={estado}
            onChange={(e) => setEstado(e.target.value as Adeudo['estado'])}
          >
            <option value="PENDIENTE">Pendientes</option>
            <option value="LIQUIDADO">Liquidados</option>
          </select>
        </label>
      </section>

      <MostrarAviso aviso={aviso} />

      <section className="al-panel">
        <Cargable consulta={adeudos}>
          {(lista) => {
            const visibles = lista.filter(
              (a) => a.estado === estado && coincide(busqueda, a.folio, a.persona),
            )
            if (visibles.length === 0) {
              return <p className="al-vacio">No hay adeudos que mostrar.</p>
            }
            return (
              <ul className="al-lista">
                {visibles.map((a) => (
                  <li key={a.id}>
                    <div>
                      <strong>
                        {a.persona.nombre}: {a.material} ({a.cantidad})
                      </strong>
                      <small>
                        {TIPO_ADEUDO[a.tipo]} · {a.persona.numeroRegistro} ·{' '}
                        {a.folio} · {fechaHora(a.fechaCreacion)}
                      </small>
                      <small>{a.descripcion}</small>
                      {a.fechaLiquidacion && (
                        <small>
                          Liquidado el {fechaHora(a.fechaLiquidacion)}. {a.notaLiquidacion}
                        </small>
                      )}
                    </div>
                    {a.estado === 'PENDIENTE' &&
                      (a.tipo === 'NO_DEVUELTO' ? (
                        // Se cierra solo al recibir el material.
                        <a className="al-boton" href="#devoluciones">Ir a devoluciones</a>
                      ) : (
                        <button
                          type="button"
                          className="al-boton"
                          onClick={() => {
                            setAviso(null)
                            setPorLiquidar(a)
                          }}
                        >
                          Liquidar
                        </button>
                      ))}
                  </li>
                ))}
              </ul>
            )
          }}
        </Cargable>
      </section>

      {porLiquidar && (
        <Modal titulo="Liquidar adeudo" onCerrar={cerrar}>
          <form
            className="al-resultado"
            onSubmit={(e) => {
              e.preventDefault()
              void liquidar(porLiquidar)
            }}
          >
            <p>
              <strong>{porLiquidar.persona.nombre}</strong>: {porLiquidar.material}{' '}
              ({porLiquidar.cantidad}). {porLiquidar.descripcion}
            </p>
            <label>
              ¿Cómo se saldó?
              <textarea
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                maxLength={500}
                rows={3}
                required
                placeholder="Limpieza, reparación o reposición"
              />
            </label>
            <p className="al-nota">Al liquidarlo, el material vuelve a estar disponible.</p>
            {error && <p className="al-aviso error" role="alert">{error}</p>}
            <div className="al-acciones">
              <button
                type="submit"
                className="al-boton principal"
                disabled={enviando || !nota.trim()}
              >
                Liquidar adeudo
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
