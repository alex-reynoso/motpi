import type { SessionPayload } from '../auth/guards/jwt-auth.guard';
import type {
  ContextoPapeleta,
  SujetoPapeleta,
} from '../motpi-engine/politicas/tipos';

/** El personal del almacén no tiene carrera ni condición académica. */
export const sujetoAlmacen = (sesion: SessionPayload): SujetoPapeleta => ({
  id: sesion.sub,
  rol: sesion.rol,
  nivelCarrera: null,
  condicionAcademica: null,
});

/** Datos que solo importan al solicitar; el almacén no los evalúa. */
export const CONTEXTO_ALMACEN: Pick<
  ContextoPapeleta,
  'practicaInscrita' | 'docenteRelacionado' | 'folioDuplicado'
> = {
  practicaInscrita: true,
  docenteRelacionado: true,
  folioDuplicado: null,
};
