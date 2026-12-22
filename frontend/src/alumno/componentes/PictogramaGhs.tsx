import type { ReactNode } from 'react'

/**
 * Símbolos simplificados de los pictogramas GHS. Siempre van con su nombre en
 * texto, para no depender solo de la imagen.
 */
const PICTOGRAMAS: Record<string, { nombre: string; simbolo: ReactNode }> = {
  GHS01: {
    nombre: 'Explosivo',
    simbolo: (
      <>
        <circle cx="50" cy="58" r="11" />
        <path d="M50 24v16M27 36l12 11M73 36L61 47M23 60h12M65 60h12M33 78l8-9M67 78l-8-9" fill="none" stroke="#111" strokeWidth="5" />
      </>
    ),
  },
  GHS02: {
    nombre: 'Inflamable',
    simbolo: (
      <>
        <path d="M51 22c3 12 17 17 17 32a18 18 0 0 1-36 0c0-8 5-11 7-18 4 3 5 7 5 10 6-6 8-14 7-24z" />
        <path d="M30 77h40" stroke="#111" strokeWidth="5" />
      </>
    ),
  },
  GHS03: {
    nombre: 'Comburente',
    simbolo: (
      <>
        <circle cx="50" cy="63" r="11" fill="none" stroke="#111" strokeWidth="6" />
        <path d="M51 20c2 9 12 13 11 25a18 18 0 0 0-24 1c-1-8 4-10 5-15 3 2 4 4 4 7 3-5 5-10 4-18z" />
        <path d="M32 80h36" stroke="#111" strokeWidth="5" />
      </>
    ),
  },
  GHS04: {
    nombre: 'Gas a presión',
    simbolo: <path d="M26 68l34-34 7 0 5-5 5 5-5 5 0 7-34 34a8.500 8.500 0 0 1-12-12z" transform="translate(-2 -4)" />,
  },
  GHS05: {
    nombre: 'Corrosivo',
    simbolo: (
      <>
        <path d="M24 34l20-8 3 6-20 8zM76 34l-20-8-3 6 20 8z" />
        <path d="M37 42v7M42 40v14M63 42v7M58 40v14" stroke="#111" strokeWidth="4" />
        <path d="M24 60h11q5 6 10 0h5v11H24zM54 62q8-5 20-3l3 5-23 6z" />
      </>
    ),
  },
  GHS06: {
    nombre: 'Tóxico',
    simbolo: (
      <>
        <path d="M50 24a17 17 0 0 1 11 30v8H39v-8a17 17 0 0 1 11-30z" />
        <circle cx="43" cy="43" r="4.500" fill="#fff" />
        <circle cx="57" cy="43" r="4.500" fill="#fff" />
        <path d="M30 64l40 14M70 64L30 78" stroke="#111" strokeWidth="5" />
      </>
    ),
  },
  GHS07: {
    nombre: 'Irritante o nocivo',
    simbolo: (
      <>
        <path d="M43 24h14l-3 35h-8z" />
        <circle cx="50" cy="70" r="7" />
      </>
    ),
  },
  GHS08: {
    nombre: 'Peligro para la salud',
    simbolo: (
      <>
        <circle cx="50" cy="29" r="9" />
        <path d="M30 78c0-24 6-36 20-36s20 12 20 36z" />
        <path d="M50 46l4 9 9-3-4 8 8 5-9 2 1 9-9-5-9 5 1-9-9-2 8-5-4-8 9 3z" fill="#fff" />
      </>
    ),
  },
  GHS09: {
    nombre: 'Peligroso para el medio ambiente',
    simbolo: (
      <>
        <path d="M38 70V34M38 50l-10-9M38 44l9-9M38 57l8-7" stroke="#111" strokeWidth="4" fill="none" />
        <path d="M24 72h30" stroke="#111" strokeWidth="4" />
        <path d="M50 64q10-10 21 0l6-5v12l-6-5q-11 9-21-2z" />
      </>
    ),
  },
}

export default function PictogramaGhs({ codigo }: { codigo: string }) {
  const pictograma = PICTOGRAMAS[codigo]
  if (!pictograma) return null

  return (
    <figure className="al-ghs">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d="M50 4L96 50 50 96 4 50z" fill="#fff" stroke="#d0021b" strokeWidth="6" />
        <g fill="#111" transform="translate(11 11) scale(.78)">
          {pictograma.simbolo}
        </g>
      </svg>
      <figcaption>
        {pictograma.nombre} <small>{codigo}</small>
      </figcaption>
    </figure>
  )
}
