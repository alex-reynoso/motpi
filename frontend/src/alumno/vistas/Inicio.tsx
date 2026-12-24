import { Cargable, Estado } from '../../compartido/componentes/Comunes'
import { POR_RECOGER, fechaHora, tiempoRestante } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type { Adeudo, Papeleta, Perfil, Reglas } from '../../compartido/tipos'

interface Props {
  perfil: Consulta<{ perfil: Perfil; reglas: Reglas }>
  papeletas: Consulta<Papeleta[]>
  adeudos: Consulta<Adeudo[]>
}

export default function Inicio({ perfil, papeletas, adeudos }: Props) {
  const pendientes = adeudos.datos?.filter((a) => a.estado === 'PENDIENTE') ?? []

  return (
    <>
      {pendientes.length > 0 && (
        <div className="al-aviso error" role="alert">
          <p>
            <strong>
              {pendientes.length === 1
                ? 'Tienes 1 adeudo pendiente'
                : `Tienes ${pendientes.length} adeudos pendientes`}
            </strong>
            : {pendientes.map((a) => a.material).join(', ')}.
          </p>
          <a className="al-boton" href="#prestamos">Ver adeudos</a>
        </div>
      )}
      {adeudos.error && <p className="al-aviso error">{adeudos.error}</p>}

      <Cargable consulta={papeletas}>
        {(lista) => {
          const activas = lista
            .filter((p) => POR_RECOGER.includes(p.estado))
            .sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega))
          const prestamos = lista
            .filter((p) => p.prestamo?.estado === 'ACTIVO')
            .sort((a, b) =>
              a.prestamo!.fechaLimite.localeCompare(b.prestamo!.fechaLimite),
            )

          return (
            <>
              <section className="al-cifras">
                <a href="#solicitudes">
                  <strong>{activas.length}</strong> Solicitudes activas
                </a>
                <a href="#prestamos">
                  <strong>{prestamos.length}</strong> Préstamos vigentes
                </a>
                <a href="#prestamos">
                  <strong>{adeudos.datos ? pendientes.length : '–'}</strong>{' '}
                  Adeudos pendientes
                </a>
              </section>

              <div className="al-columnas">
                <section className="al-panel">
                  <h3>Por recoger</h3>
                  {activas.length === 0 ? (
                    <p className="al-vacio">
                      No tienes entregas programadas.{' '}
                      <a href="#nueva">Crear una papeleta</a>
                    </p>
                  ) : (
                    <ul className="al-lista">
                      {activas.map((p) => (
                        <li key={p.id}>
                          <div>
                            <strong>{p.practica.nombre}</strong>
                            <small>
                              {fechaHora(p.fechaEntrega)}, {tiempoRestante(p.fechaEntrega)}
                            </small>
                          </div>
                          <Estado valor={p.estado} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="al-panel">
                  <h3>Próximos vencimientos</h3>
                  {prestamos.length === 0 ? (
                    <p className="al-vacio">No tienes material por devolver.</p>
                  ) : (
                    <ul className="al-lista">
                      {prestamos.map((p) => (
                        <li key={p.id}>
                          <div>
                            <strong>
                              {p.articulos
                                .filter((a) => a.pendiente > 0)
                                .map((a) => a.nombre)
                                .join(', ')}
                            </strong>
                            <small>Devolver antes del {fechaHora(p.prestamo!.fechaLimite)}</small>
                          </div>
                          <span
                            className={`al-etiqueta ${p.prestamo!.vencido ? 'error' : 'alerta'}`}
                          >
                            {p.prestamo!.vencido ? 'Venció ' : 'Vence '}
                            {tiempoRestante(p.prestamo!.fechaLimite)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )
        }}
      </Cargable>

      <Cargable consulta={perfil}>
        {({ perfil: p, reglas }) => (
          <div className="al-columnas">
            <section className="al-panel">
              <h3>Mi perfil</h3>
              <dl className="al-datos">
                <div><dt>Número de registro</dt><dd>{p.numeroRegistro ?? 'Sin registrar'}</dd></div>
                <div><dt>Carrera</dt><dd>{p.carrera ?? 'Sin registrar'}</dd></div>
                <div>
                  <dt>Condición académica</dt>
                  <dd>
                    {p.condicionAcademica === 'REGULAR'
                      ? 'Regular'
                      : p.condicionAcademica === 'IRREGULAR'
                        ? 'Irregular'
                        : 'Sin registrar'}
                  </dd>
                </div>
                <div>
                  <dt>Huella digital</dt>
                  <dd>{p.biometriaRegistrada ? 'Registrada' : 'Pendiente de registrar en el almacén'}</dd>
                </div>
              </dl>
              <h4>Mis docentes</h4>
              {p.docentes.length === 0 ? (
                <p className="al-vacio">No hay docentes ligados a tus materias.</p>
              ) : (
                <ul className="al-simple">
                  {p.docentes.map((d) => (
                    <li key={d.id}>{d.nombre}: {d.materias.join(', ')}</li>
                  ))}
                </ul>
              )}
            </section>

            <section className="al-panel">
              <h3>Reglas para tus papeletas</h3>
              <ul className="al-simple">
                <li>
                  {reglas.horario
                    ? `Recoges material de ${reglas.horario.inicio} a ${reglas.horario.fin} (${reglas.horario.etiqueta}).`
                    : 'Tu perfil no tiene nivel asignado; acude a control escolar.'}
                </li>
                <li>
                  Solicita con {reglas.anticipacionHoras} horas de anticipación,
                  salvo los materiales de entrega inmediata.
                </li>
                <li>
                  Tienes {reglas.toleranciaMinutos} minutos de tolerancia para
                  recoger; después la papeleta se cancela.
                </li>
                <li>
                  Devuelve en el plazo de cada material, de hasta{' '}
                  {reglas.horasMaximasPrestamo} horas.
                </li>
              </ul>
            </section>
          </div>
        )}
      </Cargable>
    </>
  )
}
