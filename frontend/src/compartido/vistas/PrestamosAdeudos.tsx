import { Cargable, Condicion } from '../componentes/Comunes'
import { TIPO_ADEUDO, cantidad, fechaHora, tiempoRestante } from '../formato'
import type { Consulta } from '../hooks'
import type { Adeudo, Papeleta } from '../tipos'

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
                        {` (${a.cantidad})`}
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
                          prestables(p).filter((a) => a.pendiente > 0).map((a) => {
                            const vencido = new Date(a.fechaLimiteDevolucion!) < new Date()
                            return (
                              <tr key={a.id}>
                                <td><strong>{a.nombre}</strong></td>
                                <td>{cantidad(a.pendiente, a.unidad)}</td>
                                <td>{p.folio}</td>
                                <td>{fechaHora(a.fechaLimiteDevolucion!)}</td>
                                <td>
                                  <span className={`al-etiqueta ${vencido ? 'error' : 'alerta'}`}>
                                    {vencido ? 'Venció ' : 'Vence '}
                                    {tiempoRestante(a.fechaLimiteDevolucion!)}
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
