import { API_BASE } from '../config'
import type {
  Adeudo,
  Articulo,
  DatosComprobante,
  DatosPapeleta,
  Papeleta,
  Perfil,
  Practica,
  Reglas,
  ResultadoEvaluacion,
} from './tipos'

export type ApiAlumno = ReturnType<typeof crearApiAlumno>

/**
 * Cliente de la API del alumno.
 *
 * @param alExpirar Se ejecuta si el backend rechaza la sesión (401).
 */
export function crearApiAlumno(token: string, alExpirar: () => void) {
  async function pedir<T>(ruta: string, cuerpo?: unknown): Promise<T> {
    let respuesta: Response
    try {
      respuesta = await fetch(`${API_BASE}/alumno/${ruta}`, {
        method: cuerpo ? 'POST' : 'GET',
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

  return {
    perfil: () => pedir<{ perfil: Perfil; reglas: Reglas }>('perfil'),
    practicas: () =>
      pedir<{ practicas: Practica[] }>('practicas').then((r) => r.practicas),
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
