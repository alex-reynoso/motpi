import { Cargable } from '../componentes/Comunes'
import { cantidad, fechaHora, tiempoRestante } from '../formato'
import type { Consulta } from '../hooks'
import type { Adeudo, Papeleta, RenglonPapeleta } from '../tipos'

const TIPO_ADEUDO: Record<Adeudo['tipo'], string> = {
  RETRASO: 'Devolución vencida',
  LIMPIEZA: 'Falta de limpieza',
  DANO: 'Daño',
  PERDIDA: 'Pérdida',
}

const CONDICION = {
  BUENO: { texto: 'Limpio y completo', tono: 'ok' },
  SUCIO: { texto: 'Sin limpiar', tono: 'alerta' },
  DANADO: { texto: 'Dañado', tono: 'error' },
  PERDIDO: { texto: 'Perdido', tono: 'error' },
}

function Condicion({ articulo: a }: { articulo: RenglonPapeleta }) {
  if (!a.devolucion) return <>Sin revisar</>
  const { condicion, cantidadAfectada, observaciones } = a.devolucion
  const { texto, tono } = CONDICION[condicion]
  return (
    <>
      <span className={`al-etiqueta ${tono}`}>
        {texto}
        {cantidadAfectada > 0 && ` (${cantidadAfectada} de ${a.cantidad})`}
      </span>
      {observaciones && <small> {observaciones}</small>}
    </>
  )
}

interface Props {
  papeletas: Consulta<Papeleta[]>
  adeudos: Consulta<Adeudo[]>
}

/** Los consumibles no aparecen: no se devuelven ni generan adeudo. */
export default function PrestamosAdeudos({ papeletas, adeudos }: Props) {
  return (
    <>
      <section className="al-panel">
        <h3>Adeudos</h3>
        <Cargable consulta={adeudos}>
          {(lista) =>
            lista.length === 0 ? (
              <p className="al-vacio">No tienes adeudos.</p>
            ) : (
              <ul className="al-lista">
                {lista.map((a) => (
                  <li key={a.id}>
                    <div>
                      <strong>
                        {TIPO_ADEUDO[a.tipo]}: {a.material}
                        {a.cantidad !== null && ` (${a.cantidad})`}
                      </strong>
                      <small>
                        {a.folio} · {a.descripcion}{' '}
                        {a.fechaLiquidacion
                          ? `Liquidado el ${fechaHora(a.fechaLiquidacion)}.`
                          : `Desde el ${fechaHora(a.fechaCreacion)}.`}
                      </small>
                    </div>
                    <span className={`al-etiqueta ${a.estado === 'PENDIENTE' ? 'error' : 'neutro'}`}>
                      {a.estado === 'PENDIENTE' ? 'Pendiente' : 'Liquidado'}
                    </span>
                  </li>
                ))}
              </ul>
            )
          }
        </Cargable>
      </section>

      <Cargable consulta={papeletas}>
        {(lista) => {
          const conPrestamo = lista.filter((p) => p.prestamo)
          const vigentes = conPrestamo.filter((p) => p.prestamo!.estado === 'ACTIVO')
          const devueltos = conPrestamo.filter((p) => p.prestamo!.estado !== 'ACTIVO')
          const prestables = (p: Papeleta) => p.articulos.filter((a) => !a.consumible)

          return (
            <>
              <section className="al-panel">
                <h3>Préstamos vigentes</h3>
                {vigentes.length === 0 ? (
                  <p className="al-vacio">No tienes material por devolver.</p>
                ) : (
                  <div className="al-tabla">
                    <table>
                      <thead>
                        <tr>
                          <th>Material</th><th>Cantidad</th><th>Papeleta</th>
                          <th>Devolver antes de</th><th>Plazo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vigentes.flatMap((p) =>
                          prestables(p).map((a) => {
                            const vencido = new Date(a.fechaLimite!) < new Date()
                            return (
                              <tr key={a.id}>
                                <td><strong>{a.nombre}</strong></td>
                                <td>{cantidad(a.cantidad, a.unidad)}</td>
                                <td>{p.folio}</td>
                                <td>{fechaHora(a.fechaLimite!)}</td>
                                <td>
                                  <span className={`al-etiqueta ${vencido ? 'error' : 'alerta'}`}>
                                    {vencido ? 'Venció ' : 'Vence '}
                                    {tiempoRestante(a.fechaLimite!)}
                                  </span>
                                </td>
                              </tr>
                            )
                          }),
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="al-panel">
                <h3>Historial de devoluciones</h3>
                {devueltos.length === 0 ? (
                  <p className="al-vacio">Aún no registras devoluciones.</p>
                ) : (
                  <div className="al-tabla">
                    <table>
                      <thead>
                        <tr>
                          <th>Material</th><th>Cantidad</th><th>Papeleta</th>
                          <th>Devuelto</th><th>Condición</th>
                        </tr>
                      </thead>
                      <tbody>
                        {devueltos.flatMap((p) =>
                          prestables(p).map((a) => (
                            <tr key={a.id}>
                              <td><strong>{a.nombre}</strong></td>
                              <td>{cantidad(a.cantidad, a.unidad)}</td>
                              <td>{p.folio}</td>
                              <td>{fechaHora(p.prestamo!.fechaDevolucion!)}</td>
                              <td><Condicion articulo={a} /></td>
                            </tr>
                          )),
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )
        }}
      </Cargable>
    </>
  )
}
