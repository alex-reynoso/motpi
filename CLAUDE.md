# CLAUDE.md — Memoria operativa de MOTPI

> Estado: diagnóstico inicial de la rama `dev/alumnos` (creada desde `feature/almacen-quimica`, commit `f793c36`).

## Diagnóstico de `feature/almacen-quimica`

**Ya existe y se reutiliza**

| Área | Qué hay |
|---|---|
| Auth | Login con JWT de sesión (8 h), guards globales `JwtAuthGuard` y `RolesGuard`, `@Roles`, `@Public` |
| Motor MOTPI | `EngineService` (ABAC puro para equipo electrónico) y `TokenAuditService` (`jti` con consumo atómico) |
| Préstamos | Solicitud, decisión, token y devolución de **equipos únicos** (`recursos`) |
| Almacén | `reactivos`, `lotes` (recomendación FIFO/FEFO), `pesajes` y `movimientos` |
| Académico | `materias` e `inscripciones` |
| Frontend | Login, `App.tsx` (panel) y `AlmacenQuimico` (encargado/administrador) |

**Huecos encontrados para el rol Alumno**

- El rol de alumno se llama `ESTUDIANTE` en BD y código; el requerimiento pide `ALUMNO`.
- No hay carrera/nivel, docentes relacionados, prácticas ni datos biométricos.
- `reactivos` no tiene datos de seguridad (GHS, peligrosidad, medidas) ni código QR.
- No existe material de laboratorio por cantidad (vidriería, consumibles).
- La auditoría solo guarda decisiones ligadas a una solicitud: `POST /motpi/evaluate` no se registraba.
- El token MOTPI expira en 15 min: no sirve para una entrega programada con 24 h de anticipación.
- `POST` de reactivos, lotes y pesajes no restringe rol: un alumno autenticado podía alterar el inventario.
- El panel del alumno está oculto con `{false && ...}` en `App.tsx`.
- No hay seeds, scripts de migración en `package.json` ni pruebas unitarias.
- Los 47 requerimientos globales no están en el repositorio.
