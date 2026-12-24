import { useState } from 'react'

import type { ApiAlmacen } from '../../compartido/api'
import { Cargable, Modal } from '../../compartido/componentes/Comunes'
import { cantidad, fechaHora, tiempoRestante } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type { PapeletaDePersona, RenglonPapeleta } from '../../compartido/tipos'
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
                  const vencido = new Date(a.fechaLimiteDevolucion!) < new Date()
                  return (
                    <li key={a.id}>
                      {a.nombre}: {a.pendiente} de {cantidad(a.cantidad, a.unidad)},{' '}
                      <span className={vencido ? 'al-error' : ''}>
                        {vencido ? 'venció' : 'vence'} el {fechaHora(a.fechaLimiteDevolucion!)} (
                        {tiempoRestante(a.fechaLimiteDevolucion!)})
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

/** Lista de verificación de un material, tal como la captura el encargado. */
interface Inspeccion {
  recibidas: number
  perdidas: number
  limpias: boolean
  integras: boolean
  /** Solo cuentan si la casilla correspondiente está sin marcar. */
  sucias: number
  danadas: number
  observaciones: string
}

const SIN_REVISAR: Inspeccion = {
  recibidas: 0,
  perdidas: 0,
  limpias: false,
  integras: false,
  sucias: 0,
  danadas: 0,
  observaciones: '',
}

/** Reparte lo inspeccionado en los estados que registra el backend. */
function clasificar(i: Inspeccion) {
  const sucias = i.recibidas > 0 && !i.limpias ? i.sucias : 0
  const danadas = i.recibidas > 0 && !i.integras ? i.danadas : 0
  return {
    buenas: i.recibidas - sucias - danadas,
    sucias,
    danadas,
    perdidas: i.perdidas,
  }
}

/** @returns Qué falta o no cuadra; vacío si puede registrarse. */
function problema(i: Inspeccion, pendiente: number): string {
  const { buenas, sucias, danadas } = clasificar(i)
  if (i.recibidas + i.perdidas > pendiente) {
    return `Son más de las ${pendiente} pendientes.`
  }
  if (i.recibidas === 0) return ''
  if (!i.limpias && sucias === 0) {
    return 'Marca que está limpio o indica cuántas piezas no lo están.'
  }
  if (!i.integras && danadas === 0) {
    return 'Marca que está íntegro o indica cuántas piezas tienen daños.'
  }
  return buenas < 0
    ? 'Cuenta cada pieza una vez: si está sucia y dañada, regístrala como dañada.'
    : ''
}

/** Inspección al recibir. Lo que no se declare queda pendiente. */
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
  const [revisado, setRevisado] = useState<Record<string, Inspeccion>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const de = (id: string) => revisado[id] ?? SIN_REVISAR
  const declaradas = articulos.reduce(
    (n, a) => n + de(a.id).recibidas + de(a.id).perdidas,
    0,
  )
  const porDevolver = articulos.reduce((n, a) => n + a.pendiente, 0)
  const incompleta = articulos.some((a) => problema(de(a.id), a.pendiente))

  const registrar = async () => {
    setEnviando(true)
    setError('')
    try {
      const r = await api.devolver(
        papeleta.id,
        articulos
          .filter((a) => de(a.id).recibidas + de(a.id).perdidas > 0)
          .map((a) => ({
            idDetalle: a.id,
            ...clasificar(de(a.id)),
            observaciones: de(a.id).observaciones.trim() || undefined,
          })),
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
          <strong>{papeleta.persona.nombre}</strong>. Inspecciona lo que recibes;
          lo que no captures queda pendiente.
        </p>
        <button
          type="button"
          className="al-boton"
          onClick={() =>
            setRevisado(
              Object.fromEntries(
                articulos.map((a) => [
                  a.id,
                  { ...SIN_REVISAR, recibidas: a.pendiente, limpias: true, integras: true },
                ]),
              ),
            )
          }
        >
          Todo limpio y completo
        </button>

        {articulos.map((a) => (
          <InspeccionArticulo
            key={a.id}
            articulo={a}
            valor={de(a.id)}
            onCambio={(v) => setRevisado({ ...revisado, [a.id]: v })}
          />
        ))}

        {error && <p className="al-aviso error" role="alert">{error}</p>}
        <div className="al-acciones">
          <button
            type="submit"
            className="al-boton principal"
            disabled={enviando || declaradas === 0 || incompleta}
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

function InspeccionArticulo({
  articulo: a,
  valor: v,
  onCambio,
}: {
  articulo: RenglonPapeleta
  valor: Inspeccion
  onCambio: (valor: Inspeccion) => void
}) {
  const { danadas, perdidas, sucias } = clasificar(v)
  const conAdeudo = danadas + perdidas > 0
  const falta = problema(v, a.pendiente)

  const piezas = (
    texto: string,
    clave: 'recibidas' | 'perdidas' | 'sucias' | 'danadas',
  ) => (
    <label>
      {texto}
      <input
        type="number"
        min={0}
        max={a.pendiente}
        step={1}
        // Vacío en vez de 0 para escribir sin borrar antes.
        value={v[clave] || ''}
        placeholder="0"
        onChange={(e) =>
          // Los negativos y decimales no son piezas.
          onCambio({ ...v, [clave]: Math.max(0, Math.trunc(Number(e.target.value))) })
        }
      />
    </label>
  )
  const verificacion = (texto: string, clave: 'limpias' | 'integras') => (
    <label className="al-casilla">
      <input
        type="checkbox"
        checked={v[clave]}
        onChange={(e) => onCambio({ ...v, [clave]: e.target.checked })}
      />
      {texto}
    </label>
  )

  return (
    <fieldset className="al-revision">
      <legend>
        {a.nombre} ({a.pendiente} por devolver)
      </legend>
      <div className="al-revision-piezas">
        {piezas('Piezas recibidas', 'recibidas')}
        {piezas('Piezas perdidas', 'perdidas')}
      </div>
      {v.recibidas > 0 && (
        <div className="al-revision-piezas">
          <div>
            {verificacion('Limpieza: todo limpio', 'limpias')}
            {!v.limpias && piezas('Piezas sin limpiar', 'sucias')}
          </div>
          <div>
            {verificacion('Integridad: completo y sin daños', 'integras')}
            {!v.integras && piezas('Piezas dañadas', 'danadas')}
          </div>
        </div>
      )}
      {falta && <p className="al-error" role="status">{falta}</p>}
      {v.recibidas + v.perdidas > 0 && (
        <label>
          {conAdeudo
            ? 'Describe el daño o la pérdida'
            : `Observaciones${sucias > 0 ? ' de limpieza' : ''} (opcional)`}
          <input
            value={v.observaciones}
            maxLength={500}
            required={conAdeudo}
            onChange={(e) => onCambio({ ...v, observaciones: e.target.value })}
          />
        </label>
      )}
    </fieldset>
  )
}
