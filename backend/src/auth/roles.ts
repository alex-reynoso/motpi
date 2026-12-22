/** Roles institucionales de MOTPI. */
export const ROL = {
  ALUMNO: 'ALUMNO',
  DOCENTE: 'DOCENTE',
  ENCARGADO: 'ENCARGADO_LABORATORIO',
  ADMINISTRATIVO: 'ADMINISTRATIVO',
  ADMINISTRADOR: 'ADMINISTRADOR_SISTEMA',
} as const;

/**
 * Las primeras versiones llamaron ESTUDIANTE al alumno. Se trata como sinónimo
 * para no invalidar cuentas ni endpoints existentes.
 */
export function normalizarRol(rol: string): string {
  return rol === 'ESTUDIANTE' ? ROL.ALUMNO : rol;
}

export function esAlumno(rol: string): boolean {
  return normalizarRol(rol) === ROL.ALUMNO;
}
