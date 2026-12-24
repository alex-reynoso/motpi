import { useState } from 'react'

import type { ApiAlmacen } from '../../compartido/api'
import { Cargable, Estado, Modal } from '../../compartido/componentes/Comunes'
import { cantidad, fechaHora, tiempoRestante } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type { PapeletaDePersona } from '../../compartido/tipos'
import { coincide } from '../busqueda'
import { Buscador, DatosPersona, MostrarAviso, type Aviso } from '../Compartido'

interface Props {
  api: ApiAlmacen
  papeletas: Consulta<PapeletaDePersona[]>
  onCambio: () => void
}

function Articulos({ papeleta }: { papeleta: PapeletaDePersona }) {
  return (
    <ul className="al-simple">
      {papeleta.articulos.map((a) => (
        <li key={a.id}>
          {a.nombre}: {cantidad(a.cantidad, a.unidad)}
          {a.lotes.length > 0 &&
            ` (lote ${a.lotes.map((l) => `${l.codigo}: ${cantidad(l.cantidad, a.unidad)}`).join(', ')})`}
        </li>
      ))}
    </ul>
  )
}

export default function Entregas({ api, papeletas, onCambio }: Props) {
  const [busqueda, setBusqueda] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [idEntrega, setIdEntrega] = useState<string | null>(null)
  const [errorEntrega, setErrorEntrega] = useState('')

  // Se toma de la lista para reflejar la huella recién registrada, y para
  // cerrar el diálogo si la papeleta se cancela mientras está abierto.
  const entrega = papeletas.datos?.find((p) => p.id === idEntrega)

  const ejecutar = async (
    accion: () => Promise<void>,
    alFallar = (texto: string) => setAviso({ tono: 'error', texto }),
  ) => {
    setOcupado(true)
    setAviso(null)
    setErrorEntrega('')
    try {
      await accion()
    } catch (error) {
      alFallar((error as Error).message)
    } finally {
      setOcupado(false)
      // También tras un error: pudo cancelarse o entregarse mientras tanto.
      onCambio()
    }
  }

  const entregar = (p: PapeletaDePersona) =>
    ejecutar(async () => {
      const r = await api.entregar(p.id)
      setIdEntrega(null)
      setAviso({
        tono: 'ok',
        texto: `${r.folio} entregada a ${p.persona.nombre}. ${
          r.fechaLimiteDevolucion
            ? `La primera devolución vence el ${fechaHora(r.fechaLimiteDevolucion)}.`
            : 'No hay material por devolver.'
        }`,
      })
    }, setErrorEntrega)

  return (
    <>
      <section className="al-panel al-filtros">
        <Buscador valor={busqueda} onCambio={setBusqueda} />
      </section>

      <MostrarAviso aviso={aviso} />

      <Cargable consulta={papeletas}>
        {(lista) => {
          const visibles = lista.filter((p) =>
            coincide(busqueda, p.folio, p.persona),
          )
          if (visibles.length === 0) {
            return (
              <p className="al-panel al-vacio">
                {lista.length === 0
                  ? 'No hay papeletas por entregar.'
                  : 'Ninguna papeleta coincide con la búsqueda.'}
              </p>
            )
          }
          return visibles.map((p) => (
            <article key={p.id} className="al-panel al-solicitud">
              <header>
                <div>
                  <h3>{p.persona.nombre}</h3>
                  <DatosPersona papeleta={p} />
                </div>
                <Estado valor={p.estado} />
              </header>
              <p>
                {p.practica.numero}. {p.practica.nombre} ({p.practica.materia}
                {p.persona.rol !== 'DOCENTE' && `, ${p.docente}`})
              </p>
              <p>
                Entrega: <strong>{fechaHora(p.fechaEntrega)}</strong>,{' '}
                {tiempoRestante(p.fechaEntrega)}.
                {p.entregaInmediata && ' Entrega inmediata.'}
              </p>
              <Articulos papeleta={p} />
              <div className="al-acciones">
                <button
                  type="button"
                  className="al-boton principal"
                  disabled={ocupado}
                  onClick={() => {
                    setErrorEntrega('')
                    setIdEntrega(p.id)
                  }}
                >
                  Entregar
                </button>
                {p.estado === 'AUTORIZADA' && (
                  <button
                    type="button"
                    className="al-boton"
                    disabled={ocupado}
                    onClick={() =>
                      void ejecutar(async () => {
                        await api.preparar(p.id)
                        setAviso({ tono: 'ok', texto: `${p.folio} está en preparación.` })
                      })
                    }
                  >
                    Pasar a preparación
                  </button>
                )}
              </div>
            </article>
          ))
        }}
      </Cargable>

      {entrega && (
        <Modal
          titulo={`Entregar ${entrega.folio}`}
          onCerrar={() => setIdEntrega(null)}
        >
          <div className="al-resultado">
            <div>
              <strong>{entrega.persona.nombre}</strong>
              <br />
              <DatosPersona papeleta={entrega} />
            </div>
            <p>Entrega programada: {fechaHora(entrega.fechaEntrega)}</p>
            <Articulos papeleta={entrega} />
            <p className="al-nota">
              Entrega solo al titular y solo lo que aparece en la papeleta. El
              lector de huella está simulado: confirma la identidad con su
              credencial.
            </p>
            {errorEntrega && <p className="al-aviso error" role="alert">{errorEntrega}</p>}
            <div className="al-acciones">
              {entrega.persona.biometriaRegistrada ? (
                <button
                  type="button"
                  className="al-boton principal"
                  disabled={ocupado}
                  onClick={() => void entregar(entrega)}
                >
                  {ocupado ? 'Entregando…' : 'Verificar huella y entregar'}
                </button>
              ) : (
                <button
                  type="button"
                  className="al-boton principal"
                  disabled={ocupado}
                  onClick={() =>
                    void ejecutar(async () => {
                      await api.registrarHuella(entrega.persona.id)
                    }, setErrorEntrega)
                  }
                >
                  Registrar huella
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
