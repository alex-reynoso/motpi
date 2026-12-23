import { useMemo, type CSSProperties } from 'react'

import type { Usuario } from '../auth/Login'
import { crearApiDocente } from '../compartido/api'
import Comprobante from '../compartido/componentes/Comprobante'
import Marco from '../compartido/componentes/Marco'
import { useConsulta, useRuta } from '../compartido/hooks'
import { REFRESCO_MS, usePapeletas } from '../compartido/usePapeletas'
import Catalogo from '../compartido/vistas/Catalogo'
import MisSolicitudes from '../compartido/vistas/MisSolicitudes'
import NuevaPapeleta from '../compartido/vistas/NuevaPapeleta'
import PrestamosAdeudos from '../compartido/vistas/PrestamosAdeudos'
import Grupos from './vistas/Grupos'
import Inicio from './vistas/Inicio'
import Practicas from './vistas/Practicas'
import Revisiones from './vistas/Revisiones'

const MENU = [
  { ruta: 'inicio', texto: 'Inicio', icono: '▦' },
  { ruta: 'revisiones', texto: 'Papeletas de mis alumnos', icono: '✓' },
  { ruta: 'practicas', texto: 'Prácticas', icono: '☰' },
  { ruta: 'grupos', texto: 'Mis grupos', icono: '♙' },
  { ruta: 'catalogo', texto: 'Catálogo de reactivos y materiales', icono: '⚗' },
  { ruta: 'nueva', texto: 'Nueva papeleta', icono: '✎' },
  { ruta: 'solicitudes', texto: 'Mis solicitudes', icono: '▤' },
  { ruta: 'prestamos', texto: 'Préstamos y adeudos', icono: '⇄' },
] as const
const RUTAS = MENU.map((m) => m.ruta)

interface Props {
  token: string
  usuario: Usuario
  estilos: CSSProperties
  onSalir: () => void
}

/** Aplicación del docente. */
export default function PortalDocente({ token, usuario, estilos, onSalir }: Props) {
  const ruta = useRuta(RUTAS, 'inicio')
  // onSalir cambia en cada render de App; el cliente solo depende del token.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const api = useMemo(() => crearApiDocente(token, onSalir), [token])

  const perfil = useConsulta(api.perfil)
  const practicas = useConsulta(api.practicas)
  const revisiones = useConsulta(api.revisiones, REFRESCO_MS)
  const p = usePapeletas(api)

  // Las inactivas se administran, pero no se pueden solicitar.
  const solicitables = {
    ...practicas,
    datos:
      practicas.datos
        ?.filter((x) => x.activa)
        .map((x) => ({ ...x, docentes: [] })) ?? null,
  }
  const pendientes =
    revisiones.datos?.filter((r) => r.estado === 'PENDIENTE').length ?? 0

  return (
    <Marco
      menu={MENU}
      ruta={ruta}
      avisos={{ revisiones: pendientes }}
      usuario={usuario}
      rol="Docente"
      estilos={estilos}
      onSalir={onSalir}
      onActualizar={() => {
        p.recargar()
        practicas.recargar()
        revisiones.recargar()
      }}
      superpuesto={
        p.comprobante && (
          <Comprobante
            api={api}
            id={p.comprobante}
            onCerrar={() => p.setComprobante(null)}
          />
        )
      }
    >
      {ruta === 'inicio' && (
        <Inicio
          perfil={perfil}
          revisiones={revisiones}
          papeletas={p.papeletas}
          adeudos={p.adeudos}
        />
      )}
      {ruta === 'revisiones' && (
        <Revisiones
          api={api}
          revisiones={revisiones}
          onResuelta={() => {
            revisiones.recargar()
            p.catalogo.recargar()
          }}
        />
      )}
      {ruta === 'practicas' && (
        <Practicas api={api} practicas={practicas} perfil={perfil} />
      )}
      {ruta === 'grupos' && <Grupos api={api} />}
      {ruta === 'catalogo' && (
        <Catalogo
          api={api}
          catalogo={p.catalogo}
          seleccion={p.seleccion}
          onAlternar={p.alternar}
          esDocente
        />
      )}
      {ruta === 'nueva' && (
        <NuevaPapeleta
          api={api}
          catalogo={p.catalogo}
          practicas={solicitables}
          esDocente
          reglas={perfil.datos?.reglas}
          seleccion={p.seleccion}
          onSeleccion={p.setSeleccion}
          onEnviada={p.recargar}
          onComprobante={p.setComprobante}
        />
      )}
      {ruta === 'solicitudes' && (
        <MisSolicitudes papeletas={p.papeletas} onComprobante={p.setComprobante} />
      )}
      {ruta === 'prestamos' && (
        <PrestamosAdeudos papeletas={p.papeletas} adeudos={p.adeudos} />
      )}
    </Marco>
  )
}
