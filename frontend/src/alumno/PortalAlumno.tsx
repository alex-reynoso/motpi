import { useMemo, type CSSProperties } from 'react'

import type { Usuario } from '../auth/Login'
import { crearApiAlumno } from '../compartido/api'
import Comprobante from '../compartido/componentes/Comprobante'
import Marco from '../compartido/componentes/Marco'
import { useConsulta, useRuta } from '../compartido/hooks'
import { usePapeletas } from '../compartido/usePapeletas'
import Catalogo from '../compartido/vistas/Catalogo'
import MisSolicitudes from '../compartido/vistas/MisSolicitudes'
import NuevaPapeleta from '../compartido/vistas/NuevaPapeleta'
import PrestamosAdeudos from '../compartido/vistas/PrestamosAdeudos'
import Inicio from './vistas/Inicio'

const MENU = [
  { ruta: 'inicio', texto: 'Inicio', icono: '▦' },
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

/** Aplicación del alumno. */
export default function PortalAlumno({ token, usuario, estilos, onSalir }: Props) {
  const ruta = useRuta(RUTAS, 'inicio')
  // onSalir cambia en cada render de App; el cliente solo depende del token.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const api = useMemo(() => crearApiAlumno(token, onSalir), [token])

  const perfil = useConsulta(api.perfil)
  const practicas = useConsulta(api.practicas)
  const p = usePapeletas(api)

  return (
    <Marco
      menu={MENU}
      ruta={ruta}
      usuario={usuario}
      rol="Alumno"
      estilos={estilos}
      onSalir={onSalir}
      onActualizar={() => {
        p.recargar()
        practicas.recargar()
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
        <Inicio perfil={perfil} papeletas={p.papeletas} adeudos={p.adeudos} />
      )}
      {ruta === 'catalogo' && (
        <Catalogo
          api={api}
          catalogo={p.catalogo}
          seleccion={p.seleccion}
          onAlternar={p.alternar}
        />
      )}
      {ruta === 'nueva' && (
        <NuevaPapeleta
          api={api}
          catalogo={p.catalogo}
          practicas={practicas}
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
