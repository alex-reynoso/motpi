import { useState } from 'react'

import { Cargable, Estado } from '../componentes/Comunes'
import { ESTADOS, POR_RECOGER, cantidad, fechaHora } from '../formato'
import type { Consulta } from '../hooks'
import type { EstadoPapeleta, Papeleta } from '../tipos'

const TOKEN = {
  ISSUED: 'Vigente, sin usar',
  CONSUMED: 'Usado en la entrega',
  REVOKED: 'Anulado',
}

export default function MisSolicitudes({
  papeletas,
  onComprobante,
}: {
  papeletas: Consulta<Papeleta[]>
  onComprobante: (id: string) => void
}) {
  const [estado, setEstado] = useState<EstadoPapeleta | ''>('')

  return (
    <Cargable consulta={papeletas}>
      {(lista) =>
        lista.length === 0 ? (
          <p className="al-panel al-vacio">
            Aún no envías papeletas. <a href="#nueva">Crear la primera</a>
          </p>
        ) : (
          <>
            <section className="al-panel al-filtros">
              <label>
                Estado
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as EstadoPapeleta | '')}
                >
                  <option value="">Todos</option>
                  {Object.entries(ESTADOS)
                    .filter(([clave]) => lista.some((p) => p.estado === clave))
                    .map(([clave, e]) => (
                      <option key={clave} value={clave}>{e.texto}</option>
                    ))}
                </select>
              </label>
            </section>
            {lista
              .filter((p) => !estado || p.estado === estado)
              .map((p) => (
                <article key={p.id} className="al-panel al-solicitud">
                  <header>
                    <div>
                      <h3>{p.practica.nombre}</h3>
                      <small>{p.folio} · {p.practica.materia} · {p.docente}</small>
                    </div>
                    <Estado valor={p.estado} />
                  </header>
                  <p>
                    Entrega programada: <strong>{fechaHora(p.fechaEntrega)}</strong>
                    {POR_RECOGER.includes(p.estado) &&
                      `. Se cancela si no la recoges antes de las ${fechaHora(p.fechaLimiteTolerancia).slice(-5)}.`}
                  </p>
                  {p.motivoCancelacion && (
                    <p className="al-error">
                      {p.motivoCancelacion}{' '}
                      {p.fechaCancelacion && `Cancelada el ${fechaHora(p.fechaCancelacion)}.`}
                    </p>
                  )}
                  {p.estado === 'DENEGADA' && (
                    <p className="al-error">
                      {p.comentarioRevision
                        ? `${p.docente} la rechazó: ${p.comentarioRevision}`
                        : p.decision?.justificacion}
                    </p>
                  )}
                  <details>
                    <summary>Materiales y autorización</summary>
                    <ul className="al-simple">
                      {p.articulos.map((a) => (
                        <li key={a.id}>
                          {a.nombre}: {cantidad(a.cantidad, a.unidad)}
                          {a.lotes.length > 0 &&
                            ` (lote ${a.lotes.map((l) => l.codigo).join(', ')})`}
                        </li>
                      ))}
                    </ul>
                    <dl className="al-datos">
                      <div><dt>Enviada</dt><dd>{fechaHora(p.fechaSolicitud)}</dd></div>
                      <div><dt>Justificación</dt><dd>{p.decision?.justificacion}</dd></div>
                      {p.token && (
                        <>
                          <div><dt>Identificador (jti)</dt><dd><code>{p.token.jti}</code></dd></div>
                          <div><dt>Estado del token</dt><dd>{TOKEN[p.token.estado]}</dd></div>
                        </>
                      )}
                    </dl>
                  </details>
                  {p.token && (
                    <button
                      type="button"
                      className="al-boton principal"
                      onClick={() => onComprobante(p.id)}
                    >
                      Ver comprobante
                    </button>
                  )}
                </article>
              ))}
          </>
        )
      }
    </Cargable>
  )
}
