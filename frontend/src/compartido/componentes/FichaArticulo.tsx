import { cantidad, fechaCorta } from '../formato'
import type { Articulo } from '../tipos'
import { Modal } from './Comunes'
import PictogramaGhs from './PictogramaGhs'

/** Detalle de un artículo; para reactivos, su ficha de seguridad química. */
export default function FichaArticulo({
  articulo: a,
  onCerrar,
}: {
  articulo: Articulo
  onCerrar: () => void
}) {
  const s = a.seguridad

  return (
    <Modal titulo={a.nombre} onCerrar={onCerrar}>
      {s && (
        <section>
          <h4>Seguridad química</h4>
          {s.clasificacion ? (
            <p>
              {s.palabraAdvertencia && (
                <strong className="al-advertencia">{s.palabraAdvertencia}. </strong>
              )}
              {s.clasificacion}
            </p>
          ) : (
            // La ausencia de datos no debe leerse como ausencia de riesgo.
            <p className="al-aviso alerta">
              Este reactivo aún no tiene ficha de seguridad registrada. Consulta
              al encargado antes de usarlo.
            </p>
          )}
          {s.pictogramas.length > 0 && (
            <div className="al-ghs-lista">
              {s.pictogramas.map((codigo) => (
                <PictogramaGhs key={codigo} codigo={codigo} />
              ))}
            </div>
          )}
          {s.frasesH.length > 0 && (
            <ul>
              {s.frasesH.map((frase) => (
                <li key={frase}>{frase}</li>
              ))}
            </ul>
          )}
          {s.medidas && (
            <>
              <h4>Medidas de seguridad</h4>
              <p>{s.medidas}</p>
            </>
          )}
        </section>
      )}

      <dl className="al-datos">
        {s && (
          <>
            <div><dt>Número CAS</dt><dd>{s.numeroCas ?? 'Sin registrar'}</dd></div>
            <div><dt>Fórmula</dt><dd>{s.formula ?? 'Sin registrar'}</dd></div>
          </>
        )}
        <div><dt>Disponible</dt><dd>{cantidad(a.disponible, a.unidad)}</dd></div>
        <div>
          <dt>Tipo</dt>
          <dd>{a.consumible ? 'Consumible, no se devuelve' : 'No consumible'}</dd>
        </div>
        {a.horasMaximasPrestamo && (
          <div><dt>Préstamo máximo</dt><dd>{a.horasMaximasPrestamo} horas</dd></div>
        )}
        <div><dt>Código QR</dt><dd>{a.codigoQr}</dd></div>
      </dl>
      {a.descripcion && <p>{a.descripcion}</p>}

      {a.lotes && a.lotes.disponibles.length > 0 && (
        <section>
          <h4>Lotes</h4>
          <p className="al-nota">
            El almacén asigna los lotes en este orden:{' '}
            {a.lotes.metodo === 'FEFO'
              ? 'primero el que caduca antes (FEFO).'
              : 'primero el que entró antes (FIFO/PEPS).'}
          </p>
          <div className="al-tabla">
            <table>
              <thead>
                <tr><th>Lote</th><th>Caducidad</th><th>Disponible</th></tr>
              </thead>
              <tbody>
                {a.lotes.disponibles.map((l) => (
                  <tr key={l.codigo}>
                    <td>{l.codigo}</td>
                    <td>{l.fechaCaducidad ? fechaCorta(l.fechaCaducidad) : 'No caduca'}</td>
                    <td>{cantidad(l.disponible, a.unidad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </Modal>
  )
}
