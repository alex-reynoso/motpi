import type { ApiDocente } from '../../compartido/api'
import { Cargable } from '../../compartido/componentes/Comunes'
import { useConsulta } from '../../compartido/hooks'

/** Alumnos por grupo, con lo que tienen prestado o adeudan. */
export default function Grupos({ api }: { api: ApiDocente }) {
  const grupos = useConsulta(api.grupos)

  return (
    <Cargable consulta={grupos}>
      {(lista) =>
        lista.length === 0 ? (
          <p className="al-panel al-vacio">
            Ningún grupo está ligado a tu cuenta. Consulta a administración.
          </p>
        ) : (
          lista.map((g) => (
            <section key={`${g.idMateria}-${g.periodo}`} className="al-panel">
              <h3>{g.materia}</h3>
              <small>{g.clave} · Periodo {g.periodo}</small>
              <div className="al-tabla">
                <table>
                  <thead>
                    <tr>
                      <th>Alumno</th><th>Registro</th><th>Carrera</th>
                      <th>Préstamos</th><th>Adeudos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.alumnos.map((a) => (
                      <tr key={a.id}>
                        <td><strong>{a.nombre}</strong></td>
                        <td>{a.numeroRegistro}</td>
                        <td>{a.carrera}</td>
                        <td>
                          {a.prestamosVigentes === 0 ? (
                            'Ninguno'
                          ) : (
                            <span className={`al-etiqueta ${a.prestamosVencidos ? 'error' : 'info'}`}>
                              {a.prestamosVigentes}{' '}
                              {a.prestamosVigentes === 1 ? 'vigente' : 'vigentes'}
                              {a.prestamosVencidos > 0 &&
                                `, ${a.prestamosVencidos} ${a.prestamosVencidos === 1 ? 'vencido' : 'vencidos'}`}
                            </span>
                          )}
                        </td>
                        <td>
                          {a.adeudosPendientes === 0 ? (
                            'Ninguno'
                          ) : (
                            <span className="al-etiqueta error">
                              {a.adeudosPendientes}{' '}
                              {a.adeudosPendientes === 1 ? 'pendiente' : 'pendientes'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))
        )
      }
    </Cargable>
  )
}
