# CLAUDE.md — Memoria operativa de MOTPI

Léelo antes de modificar código y actualízalo al terminar cada etapa.

## Qué es y en qué estado está

MOTPI autoriza recursos con `Sujeto + Recurso + Acción + Contexto`. Se aplica al almacén de química.

- **Rama activa:** `dev/alumnos`, creada desde `feature/almacen-quimica` (en singular; `features/...` no existe).
- **Fase actual:** rol Alumno, completo de extremo a extremo.
- **Capas:** React → controladores → servicios → motor MOTPI → PostgreSQL. No te saltes capas.

## Qué se hizo

### Encontrado en `feature/almacen-quimica`

- Login con JWT, guards globales, `@Roles` y `@Public`.
- Motor ABAC para equipo electrónico y token `jti` con consumo atómico.
- Préstamo y devolución de equipo único (`recursos`).
- Reactivos, lotes (FIFO/FEFO), pesajes, movimientos y su pantalla.
- Sin seeds, sin pruebas unitarias y con el panel de alumno oculto.

### Desarrollado en `dev/alumnos`

- **BD:** migración `1797981000000-CrearModuloAlumnos` (aditiva) y seed idempotente.
- **Motor:** `politicas/reglas-alumno.ts`, `AuditoriaService` y tokens con vencimiento configurable y revocación.
- **Backend:** módulo `papeletas` con API del alumno (`/alumno`) y contrato del almacén (`/almacen`).
- **Frontend:** portal del alumno en `src/alumno`.
- **Pruebas:** unitarias de reglas y tokens; e2e con PostgreSQL real, incluida la concurrencia.

### Cambios a lo existente

- `ESTUDIANTE` es sinónimo de `ALUMNO` (`auth/roles.ts`). Compara roles con `esAlumno()` o `normalizarRol()`.
- `InventarioSoloLecturaGuard` impide que un alumno haga `POST` de reactivos, lotes o pesajes. Los controladores del almacén no se modificaron.
- En desarrollo, el backend aplica las migraciones pendientes al arrancar (`app.module.ts`).
- `docker-compose.yml` toma sus credenciales de `backend/.env`; no hay `.env` en la raíz.
- El token se verifica contra `JWT_ISSUER`; antes contra el literal `'MOTPI'`, y con el ejemplo anterior de `.env` nunca se podía consumir.
- `POST /motpi/evaluate` y el préstamo de equipos ahora también se auditan.
- `GET /prestamos/solicitudes` y `/mis-solicitudes` devuelven solo `tipo = 'EQUIPO'`.
- Se eliminó la prueba e2e de plantilla ("Hello World"), que no correspondía a ningún endpoint.

## Qué sigue

1. **Docente:** panel, papeletas propias, material exclusivo, visto bueno (`PENDIENTE` ya existe).
2. **Encargado de almacén:** pantallas sobre `/api/v1/almacen`.
3. **Director / Administrador:** reportes, usuarios, políticas editables, consulta de `auditoria_motpi`.
4. **Integración física:** báscula, huella (implementar `LectorHuella`) e impresora.
5. **Requerimientos:** agregar los 47 al repositorio y crear la matriz de cobertura.

Las interpretaciones de reglas por confirmar están en `backend/README.md`.

## Comandos

```bash
docker compose up -d                                   # PostgreSQL; lee backend/.env
docker compose down -v                                 # BORRA la base para empezar limpia

cd backend
npm run start:dev                                      # :3000; migra y sincroniza
npm run seed                                           # datos demo, tras el primer arranque
npm run build && npm test
npm run test:e2e                                       # borra y recrea motpi_test

cd frontend
npm run dev                                            # :5173
npm run build
```

## Convenciones

- **No toques los diseños ni las rutinas heredados de `feature/almacen-quimica`** (almacén, panel, login, préstamo de equipos) sin que lo pida el usuario. Extiende desde módulos nuevos.

- Código, comentarios y mensajes en español. Commits con Conventional Commits.
- Comenta el **porqué** de una regla, no lo que ya dice el código.
- Las reglas del motor son funciones puras; los datos los reúne el servicio.
- Toda evaluación se registra con `AuditoriaService`.
- `synchronize` está **activo** (`DB_SYNCHRONIZE`) y debe apagarse antes de producción. Borra todo lo que no esté en las entidades: declara ahí cada índice, `CHECK`, `UNIQUE` y llave foránea, con el mismo nombre que en la migración.
- El trigger de inmutabilidad y la secuencia de folios solo pueden crearse por migración. No edites una ya publicada.
- PostgreSQL devuelve `numeric` como texto: usa `Number()` y `redondear()`.
- Compara horas y fechas con `common/fechas.ts`, nunca con la hora del servidor.
- Bloquea filas siempre en el orden solicitud o alumno → materiales → lotes, por id, para evitar interbloqueos.

## Trampas conocidas

- Varias dependencias son solo ESM: Jest las transpila en `backend/jest.base.js`.
- `npm run lint` del backend usa `--fix` sobre todo `src` y reformatea archivos ajenos a tu cambio. Usa `npx eslint <archivos>`.
- Los archivos anteriores a esta fase conservan errores de lint en ambos proyectos.
- Cambiar `POSTGRES_PASSWORD` no cambia la contraseña de un volumen existente.
- Revertir la migración borra papeletas, adeudos y auditoría.
