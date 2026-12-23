import { useEffect, useMemo, useState } from 'react'

import type { ApiPortal } from '../api'
import { Cargable } from '../componentes/Comunes'
import FichaArticulo from '../componentes/FichaArticulo'
import {
  abreviarUnidad,
  aIsoInstitucional,
  cantidad,
  fechaHora,
  fechaLocal,
} from '../formato'
import type { Consulta } from '../hooks'
import type {
  Articulo,
  DatosPapeleta,
  Papeleta,
  Practica,
  Reglas,
  ResultadoEvaluacion,
} from '../tipos'

interface Props {
  api: ApiPortal
  catalogo: Consulta<Articulo[]>
  /** Solo las que se pueden solicitar. */
  practicas: Consulta<Practica[]>
  /** El docente es responsable de su propia papeleta: no elige a otro. */
  esDocente?: boolean
  reglas: Reglas | undefined
  seleccion: Record<string, string>
  onSeleccion: (seleccion: Record<string, string>) => void
  onEnviada: () => void
  onComprobante: (id: string) => void
}

/** Pausa tras el último cambio antes de consultar al motor. */
const ESPERA_VALIDACION_MS = 500

export default function NuevaPapeleta({
  api,
  catalogo,
  practicas,
  esDocente = false,
  reglas,
  seleccion,
  onSeleccion,
  onEnviada,
  onComprobante,
}: Props) {
  const [idPractica, setIdPractica] = useState('')
  const [idDocente, setIdDocente] = useState('')
  const [fecha, setFecha] = useState('')
  const [hora, setHora] = useState('')
  const [ficha, setFicha] = useState<Articulo | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState('')
  const [enviada, setEnviada] = useState<Papeleta | null>(null)
  // Guarda a qué formulario corresponde cada resultado: así una respuesta
  // atrasada nunca habilita el envío de datos distintos.
  const [evaluacion, setEvaluacion] = useState<{
    clave: string
    resultado?: ResultadoEvaluacion
    error?: string
  } | null>(null)

  const practica = practicas.datos?.find((p) => p.id === idPractica)
  const elegidos = useMemo(
    () => (catalogo.datos ?? []).filter((a) => a.id in seleccion),
    [catalogo.datos, seleccion],
  )

  /** Formulario serializado, o cadena vacía si aún está incompleto. */
  const clave = useMemo(() => {
    const articulos = elegidos.map((a) => ({
      tipo: a.tipo,
      id: a.id,
      cantidad: Number(seleccion[a.id]),
    }))
    const completo =
      idPractica && (esDocente || idDocente) && fecha && hora && articulos.length > 0 &&
      articulos.every((a) => a.cantidad > 0)
    if (!completo) return ''
    const datos: DatosPapeleta = {
      idPractica,
      ...(esDocente ? {} : { idDocente }),
      fechaEntrega: aIsoInstitucional(fecha, hora),
      articulos,
    }
    return JSON.stringify(datos)
  }, [elegidos, seleccion, idPractica, idDocente, fecha, hora, esDocente])

  useEffect(() => {
    if (!clave || enviada) return
    let vigente = true
    const espera = setTimeout(() => {
      api.validar(JSON.parse(clave) as DatosPapeleta).then(
        (resultado) => vigente && setEvaluacion({ clave, resultado }),
        (error: Error) =>
          vigente && setEvaluacion({ clave, error: error.message }),
      )
    }, ESPERA_VALIDACION_MS)
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [api, clave, enviada])

  const actual = evaluacion?.clave === clave ? evaluacion : null
  const permitida = actual?.resultado?.decision === 'PERMITIDO'

  const elegirPractica = (id: string) => {
    setIdPractica(id)
    const docentes = practicas.datos?.find((p) => p.id === id)?.docentes ?? []
    setIdDocente(docentes.length === 1 ? docentes[0].id : '')
  }

  const quitar = (id: string) => {
    const resto = { ...seleccion }
    delete resto[id]
    onSeleccion(resto)
  }

  const enviar = async () => {
    setEnviando(true)
    setErrorEnvio('')
    try {
      setEnviada(await api.crear(JSON.parse(clave) as DatosPapeleta))
      onSeleccion({})
      onEnviada()
    } catch (error) {
      setErrorEnvio((error as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  const reiniciar = () => {
    setEnviada(null)
    setEvaluacion(null)
    setIdPractica('')
    setIdDocente('')
    setFecha('')
    setHora('')
  }

  if (enviada) {
    const autorizada = enviada.estado === 'AUTORIZADA'
    const pendiente = enviada.estado === 'PENDIENTE'
    return (
      <section className="al-panel al-resultado" role="status">
        <h3>
          {autorizada
            ? `Papeleta ${enviada.folio} autorizada`
            : pendiente
              ? `Papeleta ${enviada.folio} enviada a tu docente`
              : `Papeleta ${enviada.folio} rechazada`}
        </h3>
        <p>{enviada.decision?.justificacion}</p>
        {pendiente && (
          <p>
            MOTPI la permitió y el material quedó apartado. El comprobante
            estará disponible cuando {enviada.docente} dé su visto bueno, antes
            del <strong>{fechaHora(enviada.fechaEntrega)}</strong>.
          </p>
        )}
        {autorizada && (
          <p>
            Recoge tu material el <strong>{fechaHora(enviada.fechaEntrega)}</strong>.
            Ya no se pueden cambiar ni agregar materiales.
          </p>
        )}
        <div className="al-acciones">
          {autorizada && (
            <button
              type="button"
              className="al-boton principal"
              onClick={() => onComprobante(enviada.id)}
            >
              Ver comprobante
            </button>
          )}
          <button type="button" className="al-boton" onClick={reiniciar}>
            Crear otra papeleta
          </button>
        </div>
      </section>
    )
  }

  return (
    <div className="al-papeleta">
      <div>
        <section className="al-panel al-formulario">
          <h3>Práctica y entrega</h3>
          <Cargable consulta={practicas}>
            {(lista) =>
              lista.length === 0 ? (
                <p className="al-vacio">
                  {esDocente ? (
                    <>
                      No tienes prácticas activas.{' '}
                      <a href="#practicas">Administrar prácticas</a>
                    </>
                  ) : (
                    'No hay prácticas activas en tus materias. Consulta a tu docente.'
                  )}
                </p>
              ) : (
                <>
                  <label className="ancho">
                    Práctica
                    <select value={idPractica} onChange={(e) => elegirPractica(e.target.value)}>
                      <option value="">Elige una práctica</option>
                      {[...new Set(lista.map((p) => p.materia))].map((materia) => (
                        <optgroup key={materia} label={materia}>
                          {lista
                            .filter((p) => p.materia === materia)
                            .map((p) => (
                              <option key={p.id} value={p.id}>{p.numero}. {p.nombre}</option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  {!esDocente && (
                    <label className="ancho">
                      Docente
                      <select
                        value={idDocente}
                        onChange={(e) => setIdDocente(e.target.value)}
                        disabled={!practica}
                      >
                        <option value="">
                          {practica && practica.docentes.length === 0
                            ? 'Tu grupo no tiene docente asignado'
                            : 'Elige al docente'}
                        </option>
                        {practica?.docentes.map((d) => (
                          <option key={d.id} value={d.id}>{d.nombre}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {practica?.requiereVistoBueno && !esDocente && (
                    <p className="al-nota ancho">
                      Esta práctica requiere el visto bueno del docente antes de
                      la entrega.
                    </p>
                  )}
                </>
              )
            }
          </Cargable>
          <label>
            Fecha de entrega
            <input
              type="date"
              min={fechaLocal(new Date())}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </label>
          <label>
            Hora
            <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          </label>
          {reglas && (
            <p className="al-nota ancho">
              {reglas.horario &&
                `Tu horario es de ${reglas.horario.inicio} a ${reglas.horario.fin}. `}
              Solicita con {reglas.anticipacionHoras} horas de anticipación, salvo
              entrega inmediata.
            </p>
          )}
        </section>

        <section className="al-panel">
          <div className="al-encabezado">
            <h3>Materiales y reactivos</h3>
            <a className="al-boton" href="#catalogo">Agregar del catálogo</a>
          </div>
          <Cargable consulta={catalogo}>
            {() =>
              elegidos.length === 0 ? (
                <p className="al-vacio">Todavía no eliges materiales.</p>
              ) : (
                <ul className="al-lista">
                  {elegidos.map((a) => (
                    <li key={a.id}>
                      <div>
                        <strong>{a.nombre}</strong>
                        <small className={Number(seleccion[a.id]) > a.disponible ? 'al-error' : ''}>
                          {cantidad(a.disponible, a.unidad)} disponibles
                          {a.disponibilidad === 'BAJO' && ', existencias bajas'}
                        </small>
                        {a.seguridad && (
                          <button type="button" className="al-enlace" onClick={() => setFicha(a)}>
                            Ver seguridad química
                          </button>
                        )}
                      </div>
                      <div className="al-cantidad">
                        <input
                          type="number"
                          aria-label={`Cantidad de ${a.nombre} en ${a.unidad.toLowerCase()}`}
                          min={a.tipo === 'MATERIAL' ? 1 : 0.001}
                          step={a.tipo === 'MATERIAL' ? 1 : 'any'}
                          value={seleccion[a.id]}
                          onChange={(e) =>
                            onSeleccion({ ...seleccion, [a.id]: e.target.value })
                          }
                        />
                        <span>{abreviarUnidad(a.unidad)}</span>
                        <button
                          type="button"
                          className="al-boton"
                          aria-label={`Quitar ${a.nombre}`}
                          onClick={() => quitar(a.id)}
                        >
                          Quitar
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )
            }
          </Cargable>
        </section>
      </div>

      <aside className="al-panel al-evaluacion" aria-live="polite">
        <h3>Evaluación de MOTPI</h3>
        {!clave ? (
          <p className="al-vacio">
            Completa la práctica, {!esDocente && 'el docente, '}la fecha, la hora
            y los materiales para evaluar tu papeleta.
          </p>
        ) : !actual ? (
          <p className="al-vacio">Evaluando…</p>
        ) : actual.error ? (
          <p className="al-error">{actual.error}</p>
        ) : (
          <>
            <p className={`al-decision ${permitida ? 'ok' : 'error'}`}>
              {permitida ? 'Permitida' : 'Denegada'}
            </p>
            <ul className="al-reglas">
              {actual.resultado!.reglas.map((r) => (
                <li key={r.codigo} className={r.cumple ? 'ok' : 'error'}>
                  <span aria-hidden="true">{r.cumple ? '✓' : '✕'}</span>
                  <span>
                    <span className="al-oculto">{r.cumple ? 'Cumple: ' : 'No cumple: '}</span>
                    {r.mensaje}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        {errorEnvio && <p className="al-error" role="alert">{errorEnvio}</p>}
        <button
          type="button"
          className="al-boton principal"
          disabled={!permitida || enviando}
          onClick={() => void enviar()}
        >
          {enviando ? 'Enviando…' : 'Enviar papeleta'}
        </button>
        <p className="al-nota">Una vez enviada no podrás cambiar los materiales.</p>
      </aside>

      {ficha && <FichaArticulo articulo={ficha} onCerrar={() => setFicha(null)} />}
    </div>
  )
}
