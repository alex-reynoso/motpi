import { Cargable, Estado } from '../../compartido/componentes/Comunes'
import { POR_RECOGER, fechaHora, tiempoRestante } from '../../compartido/formato'
import type { Consulta } from '../../compartido/hooks'
import type {
  Adeudo,
  Papeleta,
  PapeletaDeAlumno,
  PerfilDocente,
  Reglas,
} from '../../compartido/tipos'

interface Props {
  perfil: Consulta<{ perfil: PerfilDocente; reglas: Reglas }>
  revisiones: Consulta<PapeletaDeAlumno[]>
  papeletas: Consulta<Papeleta[]>
  adeudos: Consulta<Adeudo[]>
}

export default function Inicio({ perfil, revisiones, papeletas, adeudos }: Props) {
  const porRecoger = (papeletas.datos ?? [])
    .filter((p) => POR_RECOGER.includes(p.estado))
    .sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega))
  const adeudosPendientes =
    adeudos.datos?.filter((a) => a.estado === 'PENDIENTE') ?? []

  return (
    <>
      {adeudosPendientes.length > 0 && (
        <div className="al-aviso error" role="alert">
          <p>
            <strong>Tienes adeudos pendientes:</strong>{' '}
            {adeudosPendientes.map((a) => a.material).join(', ')}.
          </p>
          <a className="al-boton" href="#prestamos">Ver adeudos</a>
        </div>
      )}

      <Cargable consulta={revisiones}>
        {(lista) => {
          const pendientes = lista
            .filter((r) => r.estado === 'PENDIENTE')
            .sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega))
          const vencidos = lista.filter((r) => r.prestamo?.vencido)
          return (
            <>
              <section className="al-cifras">
                <a href="#revisiones">
                  <strong>{pendientes.length}</strong> Esperan tu visto bueno
                </a>
                <a href="#grupos">
                  <strong>{vencidos.length}</strong> Préstamos vencidos de alumnos
                </a>
                <a href="#solicitudes">
                  <strong>{papeletas.datos ? porRecoger.length : '–'}</strong>{' '}
                  Papeletas mías por recoger
                </a>
              </section>

              <div className="al-columnas">
                <section className="al-panel">
                  <h3>Por revisar</h3>
                  {pendientes.length === 0 ? (
                    <p className="al-vacio">Ninguna papeleta espera tu visto bueno.</p>
                  ) : (
                    <ul className="al-lista">
                      {pendientes.slice(0, 5).map((r) => (
                        <li key={r.id}>
                          <div>
                            <strong>{r.alumno.nombre}</strong>
                            <small>
                              {r.practica.nombre}. Entrega {tiempoRestante(r.fechaEntrega)}
                            </small>
                          </div>
                          <a className="al-boton" href="#revisiones">Revisar</a>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="al-panel">
                  <h3>Mis próximas entregas</h3>
                  {porRecoger.length === 0 ? (
                    <p className="al-vacio">
                      No tienes entregas programadas.{' '}
                      <a href="#nueva">Crear una papeleta</a>
                    </p>
                  ) : (
                    <ul className="al-lista">
                      {porRecoger.map((p) => (
                        <li key={p.id}>
                          <div>
                            <strong>{p.practica.nombre}</strong>
                            <small>{fechaHora(p.fechaEntrega)}</small>
                          </div>
                          <Estado valor={p.estado} />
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
        {({ perfil: d, reglas }) => (
          <div className="al-columnas">
            <section className="al-panel">
              <h3>Mi perfil</h3>
              <dl className="al-datos">
                <div><dt>Número de registro</dt><dd>{d.numeroRegistro ?? 'Sin registrar'}</dd></div>
                <div><dt>Correo</dt><dd>{d.correo}</dd></div>
                <div>
                  <dt>Huella digital</dt>
                  <dd>{d.biometriaRegistrada ? 'Registrada' : 'Pendiente: se necesita para recibir material'}</dd>
                </div>
              </dl>
              <h4>Materias que imparto</h4>
              {d.materias.length === 0 ? (
                <p className="al-vacio">
                  Ningún grupo está ligado a tu cuenta. Consulta a administración.
                </p>
              ) : (
                <ul className="al-simple">
                  {d.materias.map((m) => (
                    <li key={m.id}>
                      {m.nombre} ({m.clave}): {m.alumnos}{' '}
                      {m.alumnos === 1 ? 'alumno' : 'alumnos'}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="al-panel">
              <h3>Reglas para tus papeletas</h3>
              <ul className="al-simple">
                <li>Puedes solicitar material exclusivo para docentes.</li>
                <li>No tienes horario por carrera: elige la hora que necesites.</li>
                <li>
                  Solicita con {reglas.anticipacionHoras} horas de anticipación,
                  salvo los materiales de entrega inmediata.
                </li>
                <li>
                  Tienes {reglas.toleranciaMinutos} minutos de tolerancia para
                  recoger; después la papeleta se cancela.
                </li>
              </ul>
            </section>
          </div>
        )}
      </Cargable>
    </>
  )
}
