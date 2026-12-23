import { useState } from 'react'

import type { ApiDocente } from '../../compartido/api'
import { Cargable, Estado, Modal } from '../../compartido/componentes/Comunes'
import { cantidad, fechaHora, tiempoRestante } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type { PapeletaDeAlumno } from '../../compartido/tipos'

const FILTROS = {
  pendientes: {
    texto: 'Por revisar',
    cumple: (r: PapeletaDeAlumno) => r.estado === 'PENDIENTE',
    vacio: 'Ninguna papeleta espera tu visto bueno.',
  },
  prestamos: {
    texto: 'Con préstamo vigente',
    cumple: (r: PapeletaDeAlumno) => r.prestamo?.estado === 'ACTIVO',
    vacio: 'Ningún alumno tiene material prestado.',
  },
  todas: {
    texto: 'Todas',
    cumple: () => true,
    vacio: 'Tus alumnos aún no envían papeletas.',
  },
}

interface Props {
  api: ApiDocente
  revisiones: Consulta<PapeletaDeAlumno[]>
  onResuelta: () => void
}

export default function Revisiones({ api, revisiones, onResuelta }: Props) {
  const [filtro, setFiltro] = useState<keyof typeof FILTROS>('pendientes')
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [rechazo, setRechazo] = useState<PapeletaDeAlumno | null>(null)
  const [motivo, setMotivo] = useState('')
  const [aviso, setAviso] = useState<{ tono: 'ok' | 'error'; texto: string } | null>(null)

  const resolver = async (
    r: PapeletaDeAlumno,
    accion: () => Promise<unknown>,
    exito: string,
  ) => {
    setOcupada(r.id)
    setAviso(null)
    try {
      await accion()
      setAviso({ tono: 'ok', texto: exito })
    } catch (error) {
      setAviso({ tono: 'error', texto: (error as Error).message })
    } finally {
      setOcupada(null)
      setRechazo(null)
      setMotivo('')
      // También tras un error: pudo resolverse o vencer mientras tanto.
      onResuelta()
    }
  }

  return (
    <>
      <section className="al-panel al-filtros">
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
        <p className="al-nota">
          Solo esperan tu visto bueno las prácticas que lo tienen activado.{' '}
          <a href="#practicas">Configurar prácticas</a>
        </p>
      </section>

      {aviso && (
        <p className={`al-aviso ${aviso.tono}`} role="status">{aviso.texto}</p>
      )}

      <Cargable consulta={revisiones}>
        {(lista) => {
          const visibles = lista.filter(FILTROS[filtro].cumple)
          // Primero lo que vence antes.
          if (filtro !== 'todas') {
            visibles.sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega))
          }
          if (visibles.length === 0) {
            return <p className="al-panel al-vacio">{FILTROS[filtro].vacio}</p>
          }
          return visibles.map((r) => (
            <article key={r.id} className="al-panel al-solicitud">
              <header>
                <div>
                  <h3>{r.alumno.nombre}</h3>
                  <small>
                    {r.alumno.numeroRegistro} · {r.alumno.carrera} · {r.folio}
                  </small>
                </div>
                <Estado valor={r.estado} />
              </header>
              <p>
                {r.practica.numero}. {r.practica.nombre} ({r.practica.materia})
              </p>
              <p>
                Entrega: <strong>{fechaHora(r.fechaEntrega)}</strong>
                {r.estado === 'PENDIENTE' &&
                  `, ${tiempoRestante(r.fechaEntrega)}. Si no respondes antes, se cancela.`}
              </p>
              <ul className="al-simple">
                {r.articulos.map((a) => (
                  <li key={a.id}>{a.nombre}: {cantidad(a.cantidad, a.unidad)}</li>
                ))}
              </ul>
              {r.prestamo && (
                <p className={r.prestamo.vencido ? 'al-error' : ''}>
                  {r.prestamo.estado === 'ACTIVO'
                    ? `${r.prestamo.vencido ? 'Debió devolver' : 'Debe devolver'} el material el ${fechaHora(r.prestamo.fechaLimite)}.`
                    : 'Material devuelto.'}
                </p>
              )}
              {r.comentarioRevision && <p>Motivo del rechazo: {r.comentarioRevision}</p>}
              {r.motivoCancelacion && <p className="al-error">{r.motivoCancelacion}</p>}
              <details>
                <summary>Evaluación de MOTPI</summary>
                <p>{r.decision?.justificacion}</p>
              </details>
              {r.estado === 'PENDIENTE' && (
                <div className="al-acciones">
                  <button
                    type="button"
                    className="al-boton principal"
                    disabled={ocupada !== null}
                    onClick={() =>
                      void resolver(
                        r,
                        () => api.aprobar(r.id),
                        `Papeleta ${r.folio} autorizada. ${r.alumno.nombre} ya puede ver su comprobante.`,
                      )
                    }
                  >
                    {ocupada === r.id ? 'Autorizando…' : 'Dar visto bueno'}
                  </button>
                  <button
                    type="button"
                    className="al-boton"
                    disabled={ocupada !== null}
                    onClick={() => setRechazo(r)}
                  >
                    Rechazar
                  </button>
                </div>
              )}
            </article>
          ))
        }}
      </Cargable>

      {rechazo && (
        <Modal
          titulo={`Rechazar ${rechazo.folio}`}
          onCerrar={() => {
            setRechazo(null)
            setMotivo('')
          }}
        >
          <form
            className="al-resultado"
            onSubmit={(e) => {
              e.preventDefault()
              void resolver(
                rechazo,
                () => api.rechazar(rechazo.id, motivo),
                `Papeleta ${rechazo.folio} rechazada. El material volvió al inventario.`,
              )
            }}
          >
            <label>
              Motivo para {rechazo.alumno.nombre}
              <textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={500}
                rows={4}
                required
                placeholder="Qué debe corregir para volver a enviarla"
              />
            </label>
            <div className="al-acciones">
              <button
                type="submit"
                className="al-boton principal"
                disabled={!motivo.trim() || ocupada !== null}
              >
                Rechazar papeleta
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
