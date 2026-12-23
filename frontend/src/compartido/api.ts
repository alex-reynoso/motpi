import { API_BASE } from '../config'
import type {
  Adeudo,
  Articulo,
  DatosComprobante,
  DatosPapeleta,
  DatosPractica,
  Grupo,
  Papeleta,
  PapeletaDeAlumno,
  Perfil,
  PerfilDocente,
  Practica,
  PracticaDocente,
  Reglas,
  ResultadoEvaluacion,
} from './tipos'

export type ApiPortal = ReturnType<typeof crearApiPortal>
export type ApiAlumno = ReturnType<typeof crearApiAlumno>
export type ApiDocente = ReturnType<typeof crearApiDocente>

type Pedir = <T>(ruta: string, cuerpo?: unknown, metodo?: string) => Promise<T>

/**
 * @param base Segmento del rol en la API: `alumno` o `docente`.
 * @param alExpirar Se ejecuta si el backend rechaza la sesión (401).
 */
function crearCliente(
  base: string,
  token: string,
  alExpirar: () => void,
): Pedir {
  return async function pedir<T>(
    ruta: string,
    cuerpo?: unknown,
    metodo = cuerpo ? 'POST' : 'GET',
  ): Promise<T> {
    let respuesta: Response
    try {
      respuesta = await fetch(`${API_BASE}/${base}/${ruta}`, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      })
    } catch {
      throw new Error(
        'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.',
      )
    }

    if (respuesta.status === 401) {
      alExpirar()
      throw new Error('Tu sesión expiró. Inicia sesión de nuevo.')
    }

    const datos = await respuesta.json().catch(() => null)
    if (!respuesta.ok) {
      const mensaje = datos?.message
      throw new Error(
        Array.isArray(mensaje)
          ? mensaje.join('. ')
          : mensaje || `El servidor respondió con error ${respuesta.status}.`,
      )
    }
    return datos as T
  }
}

/** Rutas que alumno y docente comparten: catálogo y papeletas propias. */
function crearApiPortal(pedir: Pedir) {
  return {
    catalogo: () =>
      pedir<{ articulos: Articulo[] }>('catalogo').then((r) => r.articulos),
    buscarQr: (codigo: string) =>
      pedir<{ articulo: Articulo }>(
        `catalogo/qr/${encodeURIComponent(codigo)}`,
      ).then((r) => r.articulo),
    validar: (datos: DatosPapeleta) =>
      pedir<ResultadoEvaluacion>('papeletas/validar', datos),
    crear: (datos: DatosPapeleta) =>
      pedir<{ papeleta: Papeleta }>('papeletas', datos).then((r) => r.papeleta),
    papeletas: () =>
      pedir<{ papeletas: Papeleta[] }>('papeletas').then((r) => r.papeletas),
    comprobante: (id: string) =>
      pedir<DatosComprobante>(`papeletas/${id}/comprobante`),
    adeudos: () =>
      pedir<{ adeudos: Adeudo[] }>('adeudos').then((r) => r.adeudos),
  }
}

export function crearApiAlumno(token: string, alExpirar: () => void) {
  const pedir = crearCliente('alumno', token, alExpirar)
  return {
    ...crearApiPortal(pedir),
    perfil: () => pedir<{ perfil: Perfil; reglas: Reglas }>('perfil'),
    practicas: () =>
      pedir<{ practicas: Practica[] }>('practicas').then((r) => r.practicas),
  }
}

export function crearApiDocente(token: string, alExpirar: () => void) {
  const pedir = crearCliente('docente', token, alExpirar)
  return {
    ...crearApiPortal(pedir),
    perfil: () => pedir<{ perfil: PerfilDocente; reglas: Reglas }>('perfil'),
    grupos: () => pedir<{ grupos: Grupo[] }>('grupos').then((r) => r.grupos),
    practicas: () =>
      pedir<{ practicas: PracticaDocente[] }>('practicas').then(
        (r) => r.practicas,
      ),
    crearPractica: (datos: Omit<DatosPractica, 'activa'> & { idMateria: number }) =>
      pedir('practicas', datos),
    editarPractica: (id: string, datos: Partial<DatosPractica>) =>
      pedir(`practicas/${id}`, datos, 'PATCH'),
    revisiones: () =>
      pedir<{ papeletas: PapeletaDeAlumno[] }>('revisiones').then(
        (r) => r.papeletas,
      ),
    aprobar: (id: string) => pedir(`revisiones/${id}/aprobar`, {}),
    rechazar: (id: string, motivo: string) =>
      pedir(`revisiones/${id}/rechazar`, { motivo }),
  }
}
