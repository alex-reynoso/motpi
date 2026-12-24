import type { PapeletaDePersona } from '../compartido/tipos'

export interface Aviso {
  tono: 'ok' | 'error'
  texto: string
}

export function MostrarAviso({ aviso }: { aviso: Aviso | null }) {
  if (!aviso) return null
  return (
    <p className={`al-aviso ${aviso.tono}`} role={aviso.tono === 'error' ? 'alert' : 'status'}>
      {aviso.texto}
    </p>
  )
}

export function Buscador({
  valor,
  onCambio,
}: {
  valor: string
  onCambio: (valor: string) => void
}) {
  return (
    <label>
      Buscar
      <input
        type="search"
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        placeholder="Folio, nombre o número de registro"
      />
    </label>
  )
}

export function DatosPersona({ papeleta: p }: { papeleta: PapeletaDePersona }) {
  const { numeroRegistro, carrera } = p.persona
  return (
    <small>
      {[numeroRegistro, carrera ?? 'Docente', p.folio].filter(Boolean).join(' · ')}
    </small>
  )
}
