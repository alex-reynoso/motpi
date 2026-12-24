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

Para cambiarla, copia `.env.template` a `.env`.

## Organización

`App.tsx` maneja la sesión y muestra el portal de cada rol: `ALUMNO` (o `ESTUDIANTE`, su nombre anterior) y `DOCENTE`. El encargado y el administrador conservan el panel previo y abren "Entrega y devolución" desde un grupo desplegable de su menú (`almacen/MenuEntregas.tsx`).

### Vistas

| Ruta | Archivo | Alumno | Docente |
|---|---|---|---|
| `#inicio` | `alumno/` y `docente/vistas/Inicio.tsx` | Sí | Sí |
| `#revisiones` | `docente/vistas/Revisiones.tsx` | | Visto bueno y seguimiento |
| `#practicas` | `docente/vistas/Practicas.tsx` | | Crear, editar y desactivar |
| `#grupos` | `docente/vistas/Grupos.tsx` | | Alumnos, préstamos y adeudos |
| `#catalogo` | `compartido/vistas/Catalogo.tsx` | Sí | Con material exclusivo |
| `#nueva` | `compartido/vistas/NuevaPapeleta.tsx` | Sí | Sin elegir docente |
| `#solicitudes` | `compartido/vistas/MisSolicitudes.tsx` | Sí | Sí |
| `#prestamos` | `compartido/vistas/PrestamosAdeudos.tsx` | Sí | Sí |

Encargado y administrador, en `almacen/vistas`:

| Ruta | Función |
|---|---|
| `#entregas` | Cola de papeletas, preparación y entrega |
| `#devoluciones` | Préstamos vigentes e inspección del material |
| `#historial` | Últimas 100 devoluciones |
| `#adeudos` | Consulta y liquidación |

### Piezas compartidas (`src/compartido`)

| Archivo | Uso |
|---|---|
| `api.ts`, `tipos.ts` | Clientes por rol y contratos del backend |
| `hooks.ts`, `usePapeletas.ts` | Carga y refresco, ruta actual, y estado de las papeletas propias |
| `formato.ts` | Fechas en hora de Ciudad de México, unidades y textos de estado |
| `componentes/Marco.tsx` | Menú y encabezado de los portales |
| `componentes/FichaArticulo.tsx`, `PictogramaGhs.tsx` | Seguridad química |
| `componentes/Comprobante.tsx` | Ticket de 80 mm |

Para un rol nuevo: crea su portal con `Marco`, su cliente en `api.ts` y agrégalo en `App.tsx`.

### Decisiones

- Las reglas **no se repiten** en el frontend: el formulario consulta al motor 500 ms después de cada cambio y solo permite enviar lo que resultó permitido.
- Existencias, solicitudes y adeudos se actualizan cada 30 s.
- El campo de QR del catálogo funciona con lectores USB, que escriben como un teclado.
- El ticket usa el diálogo de impresión del navegador; elige ahí la impresora térmica.
- La sesión vive en memoria: recargar la página pide iniciar sesión de nuevo.

## Pendiente

- Charolas de colores y portal de Director.
- Lectura de QR con cámara e impresión directa sin diálogo.
- Pruebas automatizadas de interfaz.
- Retirar de `App.tsx` los bloques antiguos deshabilitados con `false &&`, que causan los errores de lint restantes.
