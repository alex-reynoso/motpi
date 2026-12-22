# Frontend de MOTPI

Vite, React 19 y TypeScript, sin librería de rutas ni de componentes. Para levantarlo, consulta el [README principal](../README.md#levantar-el-entorno).

| Comando | Uso |
|---|---|
| `npm run dev` | Desarrollo en `http://localhost:5173` |
| `npm run build` | Verificar tipos y compilar |
| `npm run lint` | ESLint |

## Variables de entorno

| Variable | Valor por defecto |
|---|---|
| `VITE_API_URL` | `http://localhost:3000/api/v1` |

Para cambiarla, copia `.env.example` a `.env.local`.

## Organización

`App.tsx` maneja la sesión. Si el rol es `ALUMNO` (o `ESTUDIANTE`, su nombre anterior) muestra `alumno/PortalAlumno.tsx`; los demás roles conservan el panel previo.

### Vistas del alumno

| Ruta | Archivo | Contenido |
|---|---|---|
| `#inicio` | `vistas/Inicio.tsx` | Resumen, vencimientos, alertas de adeudo, perfil y reglas |
| `#catalogo` | `vistas/Catalogo.tsx` | Buscador, filtros, código QR y ficha de seguridad |
| `#nueva` | `vistas/NuevaPapeleta.tsx` | Papeleta con evaluación en tiempo real |
| `#solicitudes` | `vistas/MisSolicitudes.tsx` | Estados, justificación, `jti` y comprobante |
| `#prestamos` | `vistas/PrestamosAdeudos.tsx` | Préstamos, devoluciones y adeudos |

### Piezas compartidas (`src/alumno`)

| Archivo | Uso |
|---|---|
| `api.ts`, `tipos.ts` | Cliente y contratos del backend |
| `hooks.ts` | `useConsulta` (carga y refresco) y `useRuta` |
| `formato.ts` | Fechas en hora de Ciudad de México, unidades y textos de estado |
| `componentes/FichaArticulo.tsx`, `PictogramaGhs.tsx` | Seguridad química |
| `componentes/Comprobante.tsx` | Ticket de 80 mm con QR |

### Decisiones

- Las reglas **no se repiten** en el frontend: el formulario consulta al motor 500 ms después de cada cambio y solo permite enviar lo que resultó permitido.
- Existencias, solicitudes y adeudos se actualizan cada 30 s.
- El campo de QR funciona con lectores USB, que escriben como un teclado.
- El ticket usa el diálogo de impresión del navegador; elige ahí la impresora térmica.
- La sesión vive en memoria: recargar la página pide iniciar sesión de nuevo.

## Pendiente

- Portales de Docente, Encargado y Director.
- Lectura de QR con cámara e impresión directa sin diálogo.
- Pruebas automatizadas de interfaz.
- Retirar de `App.tsx` los bloques antiguos deshabilitados con `false &&`, que causan los errores de lint restantes.
