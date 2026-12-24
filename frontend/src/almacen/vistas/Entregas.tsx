import { useState } from 'react'

import type { ApiAlmacen } from '../../compartido/api'
import { Cargable, Estado, Modal } from '../../compartido/componentes/Comunes'
import { cantidad, fechaHora, tiempoRestante } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type { PapeletaDePersona } from '../../compartido/tipos'
import { DatosPersona, MostrarAviso, type Aviso } from '../Compartido'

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
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  /** Comprobante escaneado, en espera de confirmar la entrega. */
  const [entrega, setEntrega] = useState<{
    jwt: string
    papeleta: PapeletaDePersona
  } | null>(null)
  const [errorEntrega, setErrorEntrega] = useState('')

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
    }
  }

  const escanear = () =>
    ejecutar(async () => {
      const jwt = codigo.trim()
      // Se limpia siempre: el lector escribe el siguiente código a continuación.
      setCodigo('')
      setEntrega({ jwt, papeleta: await api.verificar(jwt) })
    })

  const registrarHuella = () =>
    ejecutar(async () => {
      await api.registrarHuella(entrega!.papeleta.persona.id)
      setEntrega({
        jwt: entrega!.jwt,
        papeleta: await api.verificar(entrega!.jwt),
      })
    }, setErrorEntrega)

  const entregar = () =>
    ejecutar(async () => {
      const { nombre } = entrega!.papeleta.persona
      const r = await api.entregar(entrega!.jwt)
      setEntrega(null)
      setAviso({
        tono: 'ok',
        texto: `${r.folio} entregada a ${nombre}. ${
          r.fechaLimiteDevolucion
            ? `La primera devolución vence el ${fechaHora(r.fechaLimiteDevolucion)}.`
            : 'No hay material por devolver.'
        }`,
      })
      onCambio()
    }, setErrorEntrega)

  const preparar = (p: PapeletaDePersona) =>
    ejecutar(async () => {
      try {
        await api.preparar(p.id)
        setAviso({ tono: 'ok', texto: `${p.folio} está en preparación.` })
      } finally {
        // También tras un error: pudo cancelarse mientras tanto.
        onCambio()
      }
    })

  return (
    <>
      <section className="al-panel al-filtros">
        <form
          className="al-escaner"
          onSubmit={(e) => {
            e.preventDefault()
            void escanear()
          }}
        >
          <label>
            Escanea el QR del comprobante
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              required
            />
          </label>
          <button type="submit" className="al-boton principal" disabled={ocupado}>
            Identificar
          </button>
        </form>
      </section>

      <MostrarAviso aviso={aviso} />

      <Cargable consulta={papeletas}>
        {(lista) =>
          lista.length === 0 ? (
            <p className="al-panel al-vacio">No hay papeletas por entregar.</p>
          ) : (
            lista.map((p) => (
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
                {p.estado === 'AUTORIZADA' && (
                  <div className="al-acciones">
                    <button
                      type="button"
                      className="al-boton"
                      disabled={ocupado}
                      onClick={() => void preparar(p)}
                    >
                      Pasar a preparación
                    </button>
                  </div>
                )}
              </article>
            ))
          )
        }
      </Cargable>

      {entrega && (
        <Modal
          titulo={`Entregar ${entrega.papeleta.folio}`}
          onCerrar={() => {
            setEntrega(null)
            setErrorEntrega('')
          }}
        >
          <div className="al-resultado">
            <div>
              <strong>{entrega.papeleta.persona.nombre}</strong>
              <br />
              <DatosPersona papeleta={entrega.papeleta} />
            </div>
            <p>Entrega programada: {fechaHora(entrega.papeleta.fechaEntrega)}</p>
            <Articulos papeleta={entrega.papeleta} />
            <p className="al-nota">
              Entrega solo al titular y solo lo que aparece en la papeleta. El
              lector de huella está simulado: confirma la identidad con su
              credencial.
            </p>
            {errorEntrega && <p className="al-aviso error" role="alert">{errorEntrega}</p>}
            <div className="al-acciones">
              {entrega.papeleta.persona.biometriaRegistrada ? (
                <button
                  type="button"
                  className="al-boton principal"
                  disabled={ocupado}
                  onClick={() => void entregar()}
                >
                  {ocupado ? 'Entregando…' : 'Verificar huella y entregar'}
                </button>
              ) : (
                <button
                  type="button"
                  className="al-boton principal"
                  disabled={ocupado}
                  onClick={() => void registrarHuella()}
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
