import { useState } from 'react'

import type { ApiAlmacen } from '../../compartido/api'
import { Cargable, Condicion } from '../../compartido/componentes/Comunes'
import { cantidad, fechaHora } from '../../compartido/formato'
import { useConsulta } from '../../compartido/hooks'
import { coincide } from '../busqueda'
import { Buscador } from '../Compartido'

/** Últimos 100 préstamos cerrados. */
export default function Historial({ api }: { api: ApiAlmacen }) {
  const devueltos = useConsulta(api.devueltos)
  const [busqueda, setBusqueda] = useState('')

  return (
    <>
      <section className="al-panel al-filtros">
        <Buscador valor={busqueda} onCambio={setBusqueda} />
      </section>
      <section className="al-panel">
        <Cargable consulta={devueltos}>
          {(lista) => {
            const visibles = lista.filter((p) =>
              coincide(busqueda, p.folio, p.persona),
            )
            if (visibles.length === 0) {
              return <p className="al-vacio">No hay devoluciones que mostrar.</p>
            }
            return (
              <div className="al-tabla">
                <table>
                  <thead>
                    <tr>
                      <th>Papeleta</th><th>Persona</th><th>Material</th>
                      <th>Cantidad</th><th>Entrega</th><th>Devolución</th><th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.flatMap((p) =>
                      p.articulos
                        .filter((a) => !a.consumible)
                        .map((a) => (
                          <tr key={a.id}>
                            <td>{p.folio}</td>
                            <td>{p.persona.nombre}</td>
                            <td><strong>{a.nombre}</strong></td>
                            <td>{cantidad(a.cantidad, a.unidad)}</td>
                            <td>
                              {fechaHora(p.prestamo!.fechaEntrega)}
                              {p.entrego && <small>{p.entrego}</small>}
                            </td>
                            <td>
                              {fechaHora(p.prestamo!.fechaDevolucion!)}
                              <small>
                                {/* Una devolución por partes puede tener varios responsables. */}
                                {[...new Set(a.estados.flatMap((e) => e.recibio ?? []))].join(', ')}
                              </small>
                            </td>
                            <td><Condicion articulo={a} /></td>
                          </tr>
                        )),
                    )}
                  </tbody>
                </table>
              </div>
            )
          }}
        </Cargable>
      </section>
    </>
  )
}
