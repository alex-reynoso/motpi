import { useState } from 'react'

import type { ApiAlmacen } from '../../compartido/api'
import { Cargable, Modal } from '../../compartido/componentes/Comunes'
import { cantidad, fechaHora, tiempoRestante } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type { PapeletaDePersona, PiezasRevisadas } from '../../compartido/tipos'
import { coincide } from '../busqueda'
import { Buscador, DatosPersona, MostrarAviso, type Aviso } from '../Compartido'

interface Props {
  api: ApiAlmacen
  prestamos: Consulta<PapeletaDePersona[]>
  onCambio: () => void
}

const pendientes = (p: PapeletaDePersona) =>
  p.articulos.filter((a) => a.pendiente > 0)

export default function Devoluciones({ api, prestamos, onCambio }: Props) {
  const [busqueda, setBusqueda] = useState('')
  const [soloVencidos, setSoloVencidos] = useState(false)
  const [revision, setRevision] = useState<PapeletaDePersona | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)

  return (
    <>
      <section className="al-panel al-filtros">
        <Buscador valor={busqueda} onCambio={setBusqueda} />
        <label className="al-casilla">
          <input
            type="checkbox"
            checked={soloVencidos}
            onChange={(e) => setSoloVencidos(e.target.checked)}
          />
          Solo vencidos
        </label>
      </section>

      <MostrarAviso aviso={aviso} />

      <Cargable consulta={prestamos}>
        {(lista) => {
          const visibles = lista.filter(
            (p) =>
              coincide(busqueda, p.folio, p.persona) &&
              (!soloVencidos || p.prestamo!.vencido),
          )
          if (visibles.length === 0) {
            return (
              <p className="al-panel al-vacio">
                {lista.length === 0
                  ? 'No hay material prestado.'
                  : 'Ningún préstamo coincide con la búsqueda.'}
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
                <span className={`al-etiqueta ${p.prestamo!.vencido ? 'error' : 'info'}`}>
                  {p.prestamo!.vencido ? 'Vencido' : 'En préstamo'}
                </span>
              </header>
              <ul className="al-simple">
                {pendientes(p).map((a) => {
                  const vencido = new Date(a.fechaLimite!) < new Date()
                  return (
                    <li key={a.id}>
                      {a.nombre}: {a.pendiente} de {cantidad(a.cantidad, a.unidad)},{' '}
                      <span className={vencido ? 'al-error' : ''}>
                        {vencido ? 'venció' : 'vence'} el {fechaHora(a.fechaLimite!)} (
                        {tiempoRestante(a.fechaLimite!)})
                      </span>
                    </li>
                  )
                })}
              </ul>
              <div className="al-acciones">
                <button
                  type="button"
                  className="al-boton principal"
                  onClick={() => {
                    setAviso(null)
                    setRevision(p)
                  }}
                >
                  Registrar devolución
                </button>
              </div>
            </article>
          ))
        }}
      </Cargable>

      {revision && (
        <Revision
          api={api}
          papeleta={revision}
          onCerrar={() => setRevision(null)}
          onRegistrada={(texto) => {
            setRevision(null)
            setAviso({ tono: 'ok', texto })
            onCambio()
          }}
        />
      )}
    </>
  )
}

const CONDICIONES: { clave: keyof PiezasRevisadas; texto: string }[] = [
  { clave: 'buenas', texto: 'Limpias y completas' },
  { clave: 'sucias', texto: 'Sin limpiar' },
  { clave: 'danadas', texto: 'Dañadas' },
  { clave: 'perdidas', texto: 'Perdidas' },
]

const SIN_REVISAR = {
  buenas: 0,
  sucias: 0,
  danadas: 0,
  perdidas: 0,
  observaciones: '',
}

/** Revisión pieza por pieza. Lo que no se declare queda pendiente. */
function Revision({
  api,
  papeleta,
  onCerrar,
  onRegistrada,
}: {
  api: ApiAlmacen
  papeleta: PapeletaDePersona
  onCerrar: () => void
  onRegistrada: (texto: string) => void
}) {
  const articulos = pendientes(papeleta)
  const [revisado, setRevisado] = useState<Record<string, typeof SIN_REVISAR>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const de = (id: string) => revisado[id] ?? SIN_REVISAR
  const cambiar = (id: string, cambios: Partial<typeof SIN_REVISAR>) =>
    setRevisado({ ...revisado, [id]: { ...de(id), ...cambios } })
  const total = (id: string) =>
    CONDICIONES.reduce((n, c) => n + de(id)[c.clave], 0)

  const declaradas = articulos.reduce((n, a) => n + total(a.id), 0)
  const porDevolver = articulos.reduce((n, a) => n + a.pendiente, 0)
  const excedido = articulos.some((a) => total(a.id) > a.pendiente)

  const registrar = async () => {
    setEnviando(true)
    setError('')
    try {
      const r = await api.devolver(
        papeleta.id,
        articulos
          .filter((a) => total(a.id) > 0)
          .map((a) => {
            const { observaciones, ...piezas } = de(a.id)
            return {
              idDetalle: a.id,
              ...piezas,
              observaciones: observaciones.trim() || undefined,
            }
          }),
      )
      onRegistrada(
        [
          r.completa
            ? `${r.folio}: devolución completa.`
            : `${r.folio}: devolución parcial, ${r.piezasPendientes === 1 ? 'falta 1 pieza' : `faltan ${r.piezasPendientes} piezas`}.`,
          r.adeudosGenerados > 0 &&
            (r.adeudosGenerados === 1
              ? 'Se generó 1 adeudo.'
              : `Se generaron ${r.adeudosGenerados} adeudos.`),
        ]
          .filter(Boolean)
          .join(' '),
      )
    } catch (e) {
      setError((e as Error).message)
      setEnviando(false)
    }
  }

  return (
    <Modal titulo={`Devolución de ${papeleta.folio}`} onCerrar={onCerrar}>
      <form
        className="al-resultado"
        onSubmit={(e) => {
          e.preventDefault()
          void registrar()
        }}
      >
        <p>
          <strong>{papeleta.persona.nombre}</strong>. Revisa cada pieza; lo que
          no captures queda pendiente.
        </p>
        <button
          type="button"
          className="al-boton"
          onClick={() =>
            setRevisado(
              Object.fromEntries(
                articulos.map((a) => [a.id, { ...SIN_REVISAR, buenas: a.pendiente }]),
              ),
            )
          }
        >
          Todo limpio y completo
        </button>

        {articulos.map((a) => {
          const r = de(a.id)
          const conAdeudo = r.danadas + r.perdidas > 0
          return (
            <fieldset key={a.id} className="al-revision">
              <legend>
                {a.nombre} ({a.pendiente} por devolver)
              </legend>
              <div className="al-revision-piezas">
                {CONDICIONES.map((c) => (
                  <label key={c.clave}>
                    {c.texto}
                    <input
                      type="number"
                      min={0}
                      max={a.pendiente}
                      step={1}
                      // Vacío en vez de 0 para escribir sin borrar antes.
                      value={r[c.clave] || ''}
                      placeholder="0"
                      onChange={(e) =>
                        cambiar(a.id, { [c.clave]: Number(e.target.value) })
                      }
                    />
                  </label>
                ))}
              </div>
              {total(a.id) > a.pendiente && (
                <p className="al-error" role="alert">
                  Son más de las {a.pendiente} pendientes.
                </p>
              )}
              {(conAdeudo || r.sucias > 0) && (
                <label>
                  {conAdeudo ? 'Describe el daño o la pérdida' : 'Observaciones (opcional)'}
                  <input
                    value={r.observaciones}
                    maxLength={500}
                    required={conAdeudo}
                    onChange={(e) => cambiar(a.id, { observaciones: e.target.value })}
                  />
                </label>
              )}
            </fieldset>
          )
        })}

        {error && <p className="al-aviso error" role="alert">{error}</p>}
        <div className="al-acciones">
          <button
            type="submit"
            className="al-boton principal"
            disabled={enviando || declaradas === 0 || excedido}
          >
            {enviando
              ? 'Registrando…'
              : `Registrar ${declaradas} de ${porDevolver} ${porDevolver === 1 ? 'pieza' : 'piezas'}`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
