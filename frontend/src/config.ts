/** URL del backend; se cambia con VITE_API_URL (ver .env.template). */
export const API_BASE: string =
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1'
