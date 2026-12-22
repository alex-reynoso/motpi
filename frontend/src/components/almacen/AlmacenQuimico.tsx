import { useEffect, useState, type FormEvent } from 'react'
import './AlmacenQuimico.css'

import { API_BASE as API } from '../../config'

interface Reactivo {
  id: string
  nombre: string
  numeroCas: string | null
  formulaQuimica: string | null
  descripcion: string | null
  unidadMedida: string
  activo: boolean
  existenciaMinima: number
  existenciaTotal: number
  estado: 'BAJO' | 'NORMAL'
}

interface Lote {
  id: string
  codigo: string
  cantidadInicial: number
  existenciaActual: number
  fechaEntrada: string
  fechaCaducidad: string | null
  reactivo: Reactivo
}

interface Pesaje {
  id: string
  pesoAnterior: number
  pesoNuevo: number
  cantidadConsumida: number
  fechaPesaje: string
  lote: Lote
}

interface Movimiento {
  id: string
  tipo: string
  cantidad: number
  existenciaAnterior: number
  existenciaNueva: number
  observaciones: string | null
  fechaMovimiento: string
  lote: Lote
}


interface Recomendacion {
  metodo: string
  loteRecomendado: Lote | null
  lotesDisponibles: Lote[]
  mensaje: string
}
type Seccion = 'reactivos' | 'lotes' | 'pesajes' | 'movimientos'

interface Props {
  token: string
}

export default function AlmacenQuimico({ token }: Props) {
  const [seccion, setSeccion] = useState<Seccion>('reactivos')
  const [reactivos, setReactivos] = useState<Reactivo[]>([])
  const [lotes, setLotes] = useState<Lote[]>([])
  const [pesajes, setPesajes] = useState<Pesaje[]>([])
  const [movimientos, setMovimientos] = useState<Movimiento[]>([])
  const [filtroFechaInicio, setFiltroFechaInicio] = useState('')
  const [filtroFechaFin, setFiltroFechaFin] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroReactivo, setFiltroReactivo] = useState('')
  const [filtroLote, setFiltroLote] = useState('')
  const [cargando, setCargando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

  const [nombre, setNombre] = useState('')
  const [cas, setCas] = useState('')
  const [formula, setFórmula] = useState('')
  const [descripcion, setDescripción] = useState('')
  const [unidad, setUnidad] = useState('GRAMOS')
const [existenciaMinima, setExistenciaMinima] = useState('0')

  const [idReactivo, setIdReactivo] = useState('')
  const [codigo, setCodigo] = useState('')
  const [cantidadInicial, setCantidadInicial] = useState('')
  const [fechaEntrada, setFechaEntrada] = useState(
    new Date().toLocaleDateString('en-CA'),
  )
  const [fechaCaducidad, setFechaCaducidad] = useState('')

  const [idLote, setIdLote] = useState('')
  const [pesoNuevo, setPesoNuevo] = useState('')
  const [idReactivoConsumo, setIdReactivoConsumo] = useState('')
  const [metodoConsumo, setMetodoConsumo] = useState('FEFO')
  const [recomendación, setRecomendacion] = useState<Recomendacion | null>(null)
  const [consultandoRecomendacion, setConsultandoRecomendacion] = useState(false)

  const encabezados: Record<Seccion, string> = {
    reactivos: 'Reactivos químicos',
    lotes: 'Lotes y existencias',
    pesajes: 'Registro de consumo',
    movimientos: 'Historial de movimientos',
  }

  async function consultar<T>(ruta: string): Promise<T> {
    const respuesta = await fetch(`${API}/${ruta}`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    if (!respuesta.ok) {
      throw new Error(`Error ${respuesta.status}: ${await respuesta.text()}`)
    }

    return respuesta.json()
  }

  async function enviar(ruta: string, datos: unknown) {
    const respuesta = await fetch(`${API}/${ruta}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(datos),
    })

    if (!respuesta.ok) {
      throw new Error(`Error ${respuesta.status}: ${await respuesta.text()}`)
    }

    return respuesta.json()
  }

  async function cargarDatos() {
    setCargando(true)
    setError('')

    try {
      const [r, l, p, m] = await Promise.all([
        consultar<Reactivo[]>('reactivos'),
        consultar<Lote[]>('lotes'),
        consultar<Pesaje[]>('pesajes'),
        consultar<Movimiento[]>('movimientos'),
      ])

      setReactivos(r)
      setLotes(l)
      setPesajes(p)
      setMovimientos(m)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos')
    } finally {
      setCargando(false)
    }
  }

  async function filtrarMovimientos(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault()
    setCargando(true)
    setError('')

    try {
      const parametros = new URLSearchParams()

      if (filtroFechaInicio) parametros.set('fechaInicio', filtroFechaInicio)
      if (filtroFechaFin) parametros.set('fechaFin', filtroFechaFin)
      if (filtroTipo) parametros.set('tipo', filtroTipo)
      if (filtroReactivo) parametros.set('idReactivo', filtroReactivo)
      if (filtroLote) parametros.set('idLote', filtroLote)

      const consulta = parametros.toString()
      const resultado = await consultar<Movimiento[]>(
        `movimientos${consulta ? `?${consulta}` : ''}`,
      )

      setMovimientos(resultado)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo filtrar el historial')
    } finally {
      setCargando(false)
    }
  }

  async function limpiarFiltros() {
    setFiltroFechaInicio('')
    setFiltroFechaFin('')
    setFiltroTipo('')
    setFiltroReactivo('')
    setFiltroLote('')
    setCargando(true)
    setError('')

    try {
      const resultado = await consultar<Movimiento[]>('movimientos')
      setMovimientos(resultado)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el historial')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    void cargarDatos()
  }, [token])

  async function registrarReactivo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMensaje('')
    setError('')

    try {
      await enviar('reactivos', {
        nombre,
        numeroCas: cas || null,
        formulaQuimica: formula || null,
        descripcion: descripcion || null,
        unidadMedida: unidad,
  existenciaMinima: Number(existenciaMinima),
      })

      setNombre('')
      setCas('')
      setFórmula('')
      setDescripción('')
      setExistenciaMinima('0')
      setMensaje('Reactivo registrado correctamente.')
      await cargarDatos()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el reactivo')
    }
  }

  async function registrarLote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMensaje('')
    setError('')

    try {
      await enviar('lotes', {
        idReactivo,
        codigo,
        cantidadInicial: Number(cantidadInicial),
        fechaEntrada,
        fechaCaducidad: fechaCaducidad || null,
      })

      setCodigo('')
      setCantidadInicial('')
      setFechaCaducidad('')
      setMensaje('Lote registrado correctamente.')
      await cargarDatos()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el lote')
    }
  }

  async function registrarPesaje(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMensaje('')
    setError('')

    try {
      const resultado = await enviar('pesajes', {
        idLote,
        pesoNuevo: Number(pesoNuevo),
      })

      setPesoNuevo('')
      setMensaje(
        `Pesaje registrado. Consumo: ${resultado.cantidadConsumida} gramos.`,
      )
      await cargarDatos()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el pesaje')
    }
  }


  async function recomendarLote() {
    if (!idReactivoConsumo) {
      setError('Selecciona un reactivo.')
      return
    }

    setError('')
    setMensaje('')
    setRecomendacion(null)
    setIdLote('')
    setConsultandoRecomendacion(true)

    try {
      const resultado = await consultar<Recomendacion>(
        `lotes/recomendacion/${encodeURIComponent(idReactivoConsumo)}?metodo=${metodoConsumo}`,
      )

      setRecomendacion(resultado)

      if (resultado.loteRecomendado) {
        setIdLote(resultado.loteRecomendado.id)
      } else {
        setMensaje(resultado.mensaje)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo recomendar un lote')
    } finally {
      setConsultandoRecomendacion(false)
    }
  }

  function fecha(valor: string) {
    return new Date(valor).toLocaleString('es-MX')
  }

  return (
    <section className="content-card almacen-quimico">
      <div className="section-heading">
        <div>
          <h3>Almacén químico</h3>
          <p>Administración de reactivos, lotes, consumo y existencias</p>
        </div>
        <button type="button" onClick={() => void cargarDatos()} disabled={cargando}>
          {cargando ? 'Actualizando...' : 'Actualizar'}
        </button>
      </div>

      <div className="almacen-resumen">
        <article>
          <span>Reactivos</span>
          <strong>{reactivos.length}</strong>
        </article>
        <article>
          <span>Lotes registrados</span>
          <strong>{lotes.length}</strong>
        </article>
        <article>
          <span>Pesajes</span>
          <strong>{pesajes.length}</strong>
        </article>
        <article>
          <span>Movimientos</span>
          <strong>{movimientos.length}</strong>
        </article>
      </div>

      <nav className="almacen-tabs">
        {(['reactivos', 'lotes', 'pesajes', 'movimientos'] as Seccion[]).map((item) => (
          <button
            key={item}
            type="button"
            className={seccion === item ? 'seleccionado' : ''}
            onClick={() => {
              setSeccion(item)
              setMensaje('')
              setError('')
            }}
          >
            {item.charAt(0).toUpperCase() + item.slice(1)}
          </button>
        ))}
      </nav>

      <h3>{encabezados[seccion]}</h3>

      {mensaje && <p className="almacen-exito">{mensaje}</p>}
      {error && <p className="almacen-error">{error}</p>}

      {cargando && <p>Consultando información...</p>}

      {seccion === 'reactivos' && (
        <>
          <form className="almacen-formulario" onSubmit={registrarReactivo}>
            <label>Nombre del reactivo<input required value={nombre} onChange={e => setNombre(e.target.value)} /></label>
            <label>Número CAS<input value={cas} onChange={e => setCas(e.target.value)} /></label>
            <label>Fórmula química<input value={formula} onChange={e => setFórmula(e.target.value)} /></label>
            <label>Unidad de medida
              <select value={unidad} onChange={e => setUnidad(e.target.value)}>
                <option value="GRAMOS">Gramos</option>
                <option value="MILILITROS">Mililitros</option>
                <option value="KILOGRAMOS">Kilogramos</option>
                <option value="LITROS">Litros</option>
                <option value="UNIDADES">Unidades</option>
              </select>
            </label>
            <label>Existencia mínima
              <input type="number" min="0" step="0.001" required value={existenciaMinima} onChange={e => setExistenciaMinima(e.target.value)} />
            </label>
            <label className="ancho-completo">Descripción<textarea value={descripcion} onChange={e => setDescripción(e.target.value)} /></label>
            <button type="submit">Registrar reactivo</button>
          </form>

          <div className="table-container">
            <table>
              <thead><tr><th>Nombre</th><th>CAS</th><th>Fórmula</th><th>Unidad</th><th>Existencia total</th><th>Existencia mínima</th><th>Estado</th></tr></thead>
              <tbody>
                {reactivos.map(r => (
                  <tr key={r.id}>
                    <td>{r.nombre}</td><td>{r.numeroCas || '-'}</td>
                    <td>{r.formulaQuimica || '-'}</td><td>{r.unidadMedida}</td>
              <td>{Number(r.existenciaTotal).toFixed(3)}</td>
              <td>{Number(r.existenciaMinima).toFixed(3)}</td>
                    <td>
                <span className={r.estado === 'BAJO' ? 'estado-stock-bajo' : 'estado-stock-normal'}>
                  {r.estado === 'BAJO' ? 'Existencia baja' : 'Normal'}
                </span>
              </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {seccion === 'lotes' && (
        <>
          <form className="almacen-formulario" onSubmit={registrarLote}>
            <label>Reactivo
              <select required value={idReactivo} onChange={e => setIdReactivo(e.target.value)}>
                <option value="">Selecciona un reactivo</option>
                {reactivos.filter(r => r.activo).map(r => (
                  <option key={r.id} value={r.id}>{r.nombre}</option>
                ))}
              </select>
            </label>
            <label>Código del lote<input required value={codigo} onChange={e => setCodigo(e.target.value)} /></label>
            <label>Cantidad inicial<input required type="number" min="0.001" step="0.001" value={cantidadInicial} onChange={e => setCantidadInicial(e.target.value)} /></label>
            <label>Fecha de entrada<input required type="date" value={fechaEntrada} onChange={e => setFechaEntrada(e.target.value)} /></label>
            <label>Fecha de caducidad<input type="date" value={fechaCaducidad} onChange={e => setFechaCaducidad(e.target.value)} /></label>
            <button type="submit">Registrar entrada</button>
          </form>

          <div className="table-container">
            <table>
              <thead><tr><th>Lote</th><th>Reactivo</th><th>Inicial</th><th>Existencia</th><th>Entrada</th><th>Caducidad</th></tr></thead>
              <tbody>
                {lotes.map(l => (
                  <tr key={l.id}>
                    <td>{l.codigo}</td><td>{l.reactivo?.nombre}</td>
                    <td>{Number(l.cantidadInicial).toFixed(3)}</td>
                    <td>{Number(l.existenciaActual).toFixed(3)} {l.reactivo?.unidadMedida}</td>
                    <td>{l.fechaEntrada}</td><td>{l.fechaCaducidad || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {seccion === 'pesajes' && (
        <>
          <form className="almacen-formulario" onSubmit={registrarPesaje}>
            <label>Reactivo
              <select
                required
                value={idReactivoConsumo}
                onChange={e => {
                  setIdReactivoConsumo(e.target.value)
                  setRecomendacion(null)
                  setIdLote('')
                }}
              >
                <option value="">Selecciona un reactivo</option>
                {reactivos.filter(r => r.activo).map(r => (
                  <option key={r.id} value={r.id}>{r.nombre}</option>
                ))}
              </select>
            </label>

            <label>Método de selección
              <select
                value={metodoConsumo}
                onChange={e => {
                  setMetodoConsumo(e.target.value)
                  setRecomendacion(null)
                  setIdLote('')
                }}
              >
                <option value="FIFO">FIFO - Primero en entrar, primero en salir</option>
                <option value="FEFO">FEFO - Primero en caducar, primero en salir</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => void recomendarLote()}
              disabled={!idReactivoConsumo || consultandoRecomendacion}
            >
              {consultandoRecomendacion ? 'Consultando...' : 'Recomendar lote'}
            </button>

            {recomendación && (
              <>
                <div className="ancho-completo">
                  <h3>Resultado de la recomendación: {recomendación.metodo}</h3>
                  <p>{recomendación.mensaje}</p>

                  {recomendación.loteRecomendado && (
                    <p>
                      Lote recomendado: <strong>{recomendación.loteRecomendado.codigo}</strong>
                      {' - '}Existencia: {recomendación.loteRecomendado.existenciaActual}
                      {' '}{recomendación.loteRecomendado.reactivo?.unidadMedida}
                    </p>
                  )}
                </div>

                {recomendación.lotesDisponibles.length > 0 && (
                  <label className="ancho-completo">Lote que se utilizará
                    <select
                      required
                      value={idLote}
                      onChange={e => setIdLote(e.target.value)}
                    >
                      <option value="">Selecciona un lote disponible</option>
                      {recomendación.lotesDisponibles.map(l => (
                        <option key={l.id} value={l.id}>
                          {l.codigo} - {l.existenciaActual} {l.reactivo?.unidadMedida}
                          {' - Caducidad: '}{l.fechaCaducidad || 'Sin caducidad'}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {idLote && (
                  <p className="ancho-completo">
                    Existencia actual: {
                      recomendación.lotesDisponibles.find(l => l.id === idLote)?.existenciaActual
                    } {recomendación.lotesDisponibles.find(l => l.id === idLote)?.reactivo?.unidadMedida}
                  </p>
                )}

                <label>Peso nuevo
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.001"
                    value={pesoNuevo}
                    onChange={e => setPesoNuevo(e.target.value)}
                  />
                </label>

                <button type="submit" disabled={!idLote || pesoNuevo === ''}>
                  Registrar pesaje y consumo
                </button>
              </>
            )}
          </form>

          <div className="table-container">
            <table>
              <thead><tr><th>Fecha</th><th>Lote</th><th>Reactivo</th><th>Peso anterior</th><th>Peso nuevo</th><th>Consumo</th></tr></thead>
              <tbody>
                {pesajes.map(p => (
                  <tr key={p.id}>
                    <td>{fecha(p.fechaPesaje)}</td><td>{p.lote?.codigo}</td>
                    <td>{p.lote?.reactivo?.nombre}</td>
                    <td>{Number(p.pesoAnterior).toFixed(3)}</td>
                    <td>{Number(p.pesoNuevo).toFixed(3)}</td>
                    <td>{Number(p.cantidadConsumida).toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {seccion === 'movimientos' && (
        <>
          <form className="almacen-formulario" onSubmit={filtrarMovimientos}>
            <label>Fecha inicial
              <input type="date" value={filtroFechaInicio}
                onChange={e => setFiltroFechaInicio(e.target.value)} />
            </label>

            <label>Fecha final
              <input type="date" value={filtroFechaFin}
                onChange={e => setFiltroFechaFin(e.target.value)} />
            </label>

            <label>Tipo de movimiento
              <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}>
                <option value="">Todos</option>
                <option value="ENTRADA">Entrada</option>
                <option value="CONSUMO">Consumo</option>
              </select>
            </label>

            <label>Reactivo
              <select value={filtroReactivo} onChange={e => setFiltroReactivo(e.target.value)}>
                <option value="">Todos</option>
                {reactivos.map(r => (
                  <option key={r.id} value={r.id}>{r.nombre}</option>
                ))}
              </select>
            </label>

            <label>Lote
              <select value={filtroLote} onChange={e => setFiltroLote(e.target.value)}>
                <option value="">Todos</option>
                {lotes.map(l => (
                  <option key={l.id} value={l.id}>{l.codigo}</option>
                ))}
              </select>
            </label>

            <button type="submit" disabled={cargando}>Buscar movimientos</button>
            <button type="button" onClick={() => void limpiarFiltros()} disabled={cargando}>
              Limpiar filtros
            </button>
          </form>

          <div className="table-container">
          <table>
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Lote</th><th>Reactivo</th><th>Cantidad</th><th>Existencia anterior</th><th>Existencia nueva</th><th>Observaciones</th></tr></thead>
            <tbody>
              {movimientos.map(m => (
                <tr key={m.id}>
                  <td>{fecha(m.fechaMovimiento)}</td><td>{m.tipo}</td>
                  <td>{m.lote?.codigo}</td><td>{m.lote?.reactivo?.nombre}</td>
                  <td>{Number(m.cantidad).toFixed(3)}</td>
                  <td>{Number(m.existenciaAnterior).toFixed(3)}</td>
                  <td>{Number(m.existenciaNueva).toFixed(3)}</td>
                  <td>{m.observaciones || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}
    </section>
  )
}







