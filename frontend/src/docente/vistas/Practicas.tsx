import { useState, type FormEvent } from 'react'

import type { ApiDocente } from '../../compartido/api'
import { Cargable, Modal } from '../../compartido/componentes/Comunes'
import type { Consulta } from '../../compartido/hooks'
import type { PerfilDocente, PracticaDocente } from '../../compartido/tipos'

interface Formulario {
  /** Nulo al crear. */
  id: string | null
  idMateria: string
  numero: string
  nombre: string
  descripcion: string
  requiereVistoBueno: boolean
  activa: boolean
}

interface Props {
  api: ApiDocente
  practicas: Consulta<PracticaDocente[]>
  perfil: Consulta<{ perfil: PerfilDocente }>
}

export default function Practicas({ api, practicas, perfil }: Props) {
  const [formulario, setFormulario] = useState<Formulario | null>(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const materias = perfil.datos?.perfil.materias ?? []

  const cerrar = () => {
    setFormulario(null)
    setError('')
  }

  const nueva = () => {
    const materia = materias[0]
    // Propone el siguiente número libre de la materia.
    const usados = (practicas.datos ?? [])
      .filter((p) => p.idMateria === materia.id)
      .map((p) => p.numero)
    setFormulario({
      id: null,
      idMateria: String(materia.id),
      numero: String(Math.max(0, ...usados) + 1),
      nombre: '',
      descripcion: '',
      requiereVistoBueno: false,
      activa: true,
    })
  }

  const editar = (p: PracticaDocente) =>
    setFormulario({
      id: p.id,
      idMateria: String(p.idMateria),
      numero: String(p.numero),
      nombre: p.nombre,
      descripcion: p.descripcion ?? '',
      requiereVistoBueno: p.requiereVistoBueno,
      activa: p.activa,
    })

  const guardar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (!formulario) return
    const { id, idMateria, activa, ...campos } = formulario
    const datos = { ...campos, numero: Number(campos.numero) }
    setGuardando(true)
    setError('')
    try {
      if (id) await api.editarPractica(id, { ...datos, activa })
      else await api.crearPractica({ ...datos, idMateria: Number(idMateria) })
      cerrar()
      practicas.recargar()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  const cambiar = (cambios: Partial<Formulario>) =>
    setFormulario((f) => f && { ...f, ...cambios })

  return (
    <>
      <section className="al-panel">
        <div className="al-encabezado">
          <p className="al-nota">
            Tus alumnos eligen una de estas prácticas al crear su papeleta.
          </p>
          <button
            type="button"
            className="al-boton principal"
            disabled={materias.length === 0}
            onClick={nueva}
          >
            Nueva práctica
          </button>
        </div>
      </section>

      <Cargable consulta={practicas}>
        {(lista) =>
          lista.length === 0 ? (
            <p className="al-panel al-vacio">
              {materias.length === 0
                ? 'No tienes materias asignadas, por lo que no puedes crear prácticas.'
                : 'Aún no hay prácticas en tus materias.'}
            </p>
          ) : (
            [...new Set(lista.map((p) => p.materia))].map((materia) => (
              <section key={materia} className="al-panel">
                <h3>{materia}</h3>
                <ul className="al-lista">
                  {lista
                    .filter((p) => p.materia === materia)
                    .map((p) => (
                      <li key={p.id}>
                        <div>
                          <strong>{p.numero}. {p.nombre}</strong>
                          {p.descripcion && <small>{p.descripcion}</small>}
                        </div>
                        <div className="al-etiquetas">
                          {p.requiereVistoBueno && (
                            <span className="al-etiqueta info">Con visto bueno</span>
                          )}
                          {!p.activa && <span className="al-etiqueta neutro">Inactiva</span>}
                        </div>
                        <button
                          type="button"
                          className="al-boton"
                          aria-label={`Editar ${p.nombre}`}
                          onClick={() => editar(p)}
                        >
                          Editar
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            ))
          )
        }
      </Cargable>

      {formulario && (
        <Modal
          titulo={formulario.id ? 'Editar práctica' : 'Nueva práctica'}
          onCerrar={cerrar}
        >
          <form className="al-formulario" onSubmit={(e) => void guardar(e)}>
            <label>
              Materia
              <select
                value={formulario.idMateria}
                onChange={(e) => cambiar({ idMateria: e.target.value })}
                disabled={formulario.id !== null}
              >
                {materias.map((m) => (
                  <option key={m.id} value={m.id}>{m.nombre}</option>
                ))}
              </select>
            </label>
            <label>
              Número
              <input
                type="number"
                min={1}
                max={999}
                required
                value={formulario.numero}
                onChange={(e) => cambiar({ numero: e.target.value })}
              />
            </label>
            <label className="ancho">
              Nombre
              <input
                required
                maxLength={150}
                value={formulario.nombre}
                onChange={(e) => cambiar({ nombre: e.target.value })}
              />
            </label>
            <label className="ancho">
              Descripción (opcional)
              <textarea
                rows={3}
                maxLength={2000}
                value={formulario.descripcion}
                onChange={(e) => cambiar({ descripcion: e.target.value })}
              />
            </label>
            <label className="al-casilla ancho">
              <input
                type="checkbox"
                checked={formulario.requiereVistoBueno}
                onChange={(e) => cambiar({ requiereVistoBueno: e.target.checked })}
              />
              Pedir mi visto bueno antes de entregar el material
            </label>
            {formulario.id && (
              <label className="al-casilla ancho">
                <input
                  type="checkbox"
                  checked={formulario.activa}
                  onChange={(e) => cambiar({ activa: e.target.checked })}
                />
                Activa: los alumnos pueden solicitar material para ella
              </label>
            )}
            {error && <p className="al-error ancho" role="alert">{error}</p>}
            <div className="al-acciones ancho">
              <button type="submit" className="al-boton principal" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar práctica'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
