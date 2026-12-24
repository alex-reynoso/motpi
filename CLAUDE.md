# CLAUDE.md — Memoria operativa de MOTPI

Léelo antes de modificar código y actualízalo al terminar cada etapa.

## Qué es y en qué estado está

MOTPI (Motor de Políticas Institucionales) autoriza recursos con `Sujeto + Recurso + Acción + Contexto`. Se aplica al almacén de química.

- **Rama activa:** `dev/alumnos`, creada desde `feature/almacen-quimica`.
- **Fase actual:** apartados 4 y 5 terminados, salvo el lector físico de huella. Sigue el 6.
- **Capas (no te saltes ninguna):** Vite + React → controladores NestJS → servicios → motor de políticas MOTPI → PostgreSQL en Docker.

## Reparto del equipo

| Quién | Apartados | Código |
|---|---|---|
| Compañero | 1 Usuarios, 2 Inventario, 3 Seguridad química | `usuarios`, `academico`, `reactivos`, `lotes`, `pesajes`, `movimientos`, `inventario`, `components/almacen` |
| Nosotros | 4 a 8 | `papeletas`, `motpi-engine`, `src/alumno`, `src/docente`, `src/almacen`, `src/compartido` |

**No modifiques ni sobrescribas la lógica del compañero sin necesidad.** Consume sus entidades y respeta sus contratos. Si necesitas un campo nuevo en una entidad suya, agrégalo por migración, con valor por defecto, y anótalo aquí. Ya agregamos:

- `usuarios`: `nivel_carrera`, `carrera`, `biometria_registrada`.
- `inscripciones`: `id_docente`.
- `reactivos`: ficha GHS, `soloDocente`, `entregaInmediata`, `metodoAsignacion`, `codigoQr`.

## Checklist de Requerimientos Funcionales (47 total)

`[x]` realizado y probado · `[ ]` pendiente · `[~]` en progreso o a cargo del compañero

### 1. Gestión de usuarios (A cargo del compañero)
- [~] Registrar estudiantes, docentes y encargados.
- [~] Administrar roles de director y administrador.
- [~] Gestionar números de registro, carreras y relaciones entre alumnos y docentes.
- [~] Asignar permisos según el rol.

### 2. Gestión de inventario (A cargo del compañero)
- [~] Registrar reactivos y materiales.
- [~] Controlar entradas y salidas mediante báscula.
- [~] Calcular automáticamente el consumo de reactivos.
- [~] Actualizar existencias en tiempo real.
- [~] Identificar reactivos mediante códigos QR.
- [~] Controlar lotes y fechas de caducidad.
- [~] Aplicar métodos FIFO (PEPS) y FEFO.
- [~] Generar alertas de existencias bajas.

### 3. Seguridad química (A cargo del compañero)
- [~] Clasificar reactivos según su peligrosidad.
- [~] Mostrar pictogramas GHS.
- [~] Registrar número CAS y medidas de seguridad.

### 4. Solicitudes y préstamos
- [x] Gestionar solicitudes digitales de material. (`PapeletasService`)
- [x] Restringir horarios de papeletas. (`HORARIO_CARRERA`)
  - Tecnólogos: 7:30 a. m. – 2:30 p. m.
  - Ingenieros: 3:00 p. m. – 8:00 p. m.
- [x] Exigir 24 horas de anticipación. (`ANTICIPACION_24H`)
- [x] Evitar solicitudes duplicadas para una misma práctica. (`NO_DUPLICIDAD` e índice único)
- [x] Restringir materiales exclusivos para docentes. (`EXCLUSIVO_DOCENTE`)
- [x] Permitir entregas inmediatas de materiales autorizados. (`entregaInmediata`)
- [x] Notificar falta de disponibilidad. (`DISPONIBILIDAD` y avisos del catálogo)
- [x] Entregar únicamente al solicitante. (Token ligado a su cuenta y `IDENTIDAD_VERIFICADA`)
- [~] Identificar estudiantes mediante huella digital. **Simulado:** falta el lector físico (`LectorHuella`).
- [x] Impedir cambios o materiales adicionales. (`PAPELETA_INMUTABLE` y trigger)
- [x] Cancelar entregas después de 15 minutos de tolerancia. (`ToleranciaService`)

### 5. Entrega y devolución
- [x] Registrar entregas y devoluciones. (Fecha, responsable y `jti` consumido)
- [x] Verificar limpieza y buen estado del material. (Lista de inspección por material)
- [x] Controlar préstamos de hasta 72 horas, según el material. (`detalle_papeleta.fecha_limite_devolucion`; `VencimientosService`)
- [x] Registrar devoluciones pendientes, daños y pérdidas. (`PENDIENTE`, `DEVUELTO_OK`, `SIN_LIMPIAR`, `CON_DAÑO`, `PERDIDO`)
- [x] Generar adeudos por material no devuelto. (`GeneracionAdeudosService`)
- [x] Excluir consumibles de los adeudos por consumo autorizado. (`CONSUMO_AUTORIZADO`)

### 6. Organización del almacén (SIGUIENTE PASO)

Regla confirmada: **el encargado asigna el color de charola a un docente, por materia**. Un docente puede tener un color distinto en cada materia que imparte.

- [ ] Organizar solicitudes mediante charolas de colores.
- [ ] Relacionar charolas con docentes.
- [ ] Organizar la preparación de materiales entre turnos.
- [~] Registrar responsables de preparación y entrega. La entrega ya guarda `id_entrego`; la preparación solo consta en la auditoría.

### 7. Reportes y trazabilidad
- [ ] Generar reportes de existencias, entradas y salidas.
- [ ] Generar reportes de consumo de reactivos.
- [ ] Generar reportes de préstamos y adeudos.
- [ ] Consultar historial por alumno, docente y reactivo.
- [ ] Filtrar reportes por fechas, usuarios, carreras y materiales.
- [~] Imprimir comprobantes mediante impresora de tickets. El ticket de 80 mm se imprime desde el navegador; falta probarlo en la impresora real.

### 8. Motor de políticas MOTPI (Transversal)
- [x] Evaluar solicitudes según sujeto, recurso, acción y contexto.
- [x] Aplicar automáticamente las reglas institucionales.
- [x] Autorizar o rechazar operaciones justificando las decisiones.
- [x] Registrar auditorías de las operaciones.
- [x] Controlar el consumo único de tokens mediante JTI y estados en base de datos.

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

### Desarrollado para el rol Docente

- **BD:** migración `1797990000000-AgregarRolDocente` (visto bueno por práctica, rol del solicitante y revisión).
- **Motor:** `politicas/reglas-docente.ts` y la acción `REVISAR_PAPELETA`. Cada regla puede limitarse a ciertos `roles`.
- **Backend:** API `/docente` (perfil, grupos, prácticas, revisiones y papeletas propias). `PapeletasService`, `AdeudosService` y `CatalogoService` sirven a ambos roles.
- **Frontend:** portal en `src/docente`; lo común con el alumno pasó a `src/compartido`.
- **Pruebas:** `reglas-docente.spec.ts` y `docentes.e2e-spec.ts`.

### Desarrollado para Entrega y devolución

- **BD:** migración `1798070000000-AgregarEntregaDevolucion`. Un renglón admite varias devoluciones (`cantidad`, `id_recibio`) y los adeudos guardan nota y responsable.
- **Motor:** `politicas/reglas-almacen.ts` con las acciones `PREPARAR_PAPELETA`, `DEVOLVER_MATERIAL` y `LIQUIDAR_ADEUDO`.
- **Backend:** `DevolucionesService`, `VencimientosService` y las consultas de `/almacen`.
- **BD:** `1798075000000-CompletarEntregaDevolucion` guarda el plazo por material, quién entregó y el `jti` de cada devolución.
- **Adeudos:** solo los crea `GeneracionAdeudosService`, que los evalúa con `GENERAR_ADEUDO` y los audita.
- **Sin QR en la entrega:** el encargado elige la papeleta de la cola y verifica la huella. El `jti` se consume en el servidor y el comprobante es solo una constancia. El QR del catálogo identifica reactivos (apartado 2) y se conserva.
- **Frontend:** `src/almacen`. El menú del panel heredado tiene un grupo desplegable (`MenuEntregas`) y su contenido se oculta mientras se usa esta sección.
- **Pruebas:** `reglas-almacen.spec.ts` y `devoluciones.e2e-spec.ts`.

### Tablas de PostgreSQL

Revisadas las 24: todas tienen uso y ninguna se eliminó. `recursos`, `laboratorios` y `detalle_solicitud` pertenecen al préstamo de equipo heredado; están vacías y su pantalla está oculta, pero su API y el panel del administrador las consultan. Eliminarlas implica retirar también ese módulo.

### Cambios a lo existente

- `ESTUDIANTE` es sinónimo de `ALUMNO` (`auth/roles.ts`). Compara roles con `esAlumno()` o `normalizarRol()`.
- `InventarioSoloLecturaGuard` impide que un alumno o docente haga `POST` de reactivos, lotes o pesajes. Los controladores del almacén no se modificaron.
- En desarrollo, el backend aplica las migraciones pendientes al arrancar (`app.module.ts`).
- `docker-compose.yml` toma sus credenciales de `backend/.env`; no hay `.env` en la raíz.
- El token se verifica contra `JWT_ISSUER`; antes contra el literal `'MOTPI'`, y con el ejemplo anterior de `.env` nunca se podía consumir.
- `POST /motpi/evaluate` y el préstamo de equipos ahora también se auditan.
- `GET /prestamos/solicitudes` y `/mis-solicitudes` devuelven solo `tipo = 'EQUIPO'`.
- Se eliminó la prueba e2e de plantilla ("Hello World"), que no correspondía a ningún endpoint.

## Qué sigue

1. **Apartado 6, siguiente paso:** charola por docente y materia, preparación entre turnos y responsable de la preparación. Después, el 7.
2. **Integración física:** lector de huella, báscula (con el compañero) e impresora de tickets.
3. **Antes de producción:** `DB_SYNCHRONIZE=false` y secretos JWT reales.

Las interpretaciones de reglas por confirmar están en `backend/README.md`.

## Comandos

```bash
docker compose up -d                                   # PostgreSQL; lee backend/.env
docker compose down -v                                 # BORRA la base para empezar limpia

cd backend
npm run start:dev                                      # :3000; migra y sincroniza
npm run seed                                           # datos demo, tras el primer arranque
npm run build && npm test
npm run test:e2e                                       # crea motpi_test y la elimina al terminar

cd frontend
npm run dev                                            # :5173
npm run build
```

## Convenciones

- **No toques los diseños ni las rutinas heredados de `feature/almacen-quimica`** (almacén, panel, login, préstamo de equipos) sin que lo pida el usuario. Extiende desde módulos nuevos.

- Código, comentarios y mensajes en español. Commits con Conventional Commits.
- Comenta el **porqué** de una regla, no lo que ya dice el código.
- Las reglas del motor son funciones puras; los datos los reúne el servicio.
- `ROL_SOLICITANTE` aplica a todos los roles a propósito: sin ella, un rol sin reglas propias quedaría autorizado.
- El `jti` de una papeleta solo se consume al registrar la entrega. Muéstralo únicamente a su dueño.
- Toda evaluación se registra con `AuditoriaService`.
- `synchronize` está **activo** (`DB_SYNCHRONIZE`) y debe apagarse antes de producción. Borra todo lo que no esté en las entidades: declara ahí cada índice, `CHECK`, `UNIQUE` y llave foránea, con el mismo nombre que en la migración.
- El trigger de `detalle_papeleta` solo admite fijar una vez `fecha_limite_devolucion`.
- El trigger de inmutabilidad y la secuencia de folios solo pueden crearse por migración. No edites una ya publicada.
- PostgreSQL devuelve `numeric` como texto: usa `Number()` y `redondear()`.
- `NO_DEVUELTO` se cierra solo al registrar la devolución; nunca se liquida a mano.
- Compara horas y fechas con `common/fechas.ts`, nunca con la hora del servidor.
- Bloquea filas siempre en el orden solicitud, préstamo o alumno → materiales → lotes, por id, para evitar interbloqueos.

## Trampas conocidas

- Varias dependencias son solo ESM: Jest las transpila en `backend/jest.base.js`.
- `npm run lint` del backend usa `--fix` sobre todo `src` y reformatea archivos ajenos a tu cambio. Usa `npx eslint <archivos>`.
- Los archivos anteriores a esta fase conservan errores de lint en ambos proyectos.
- Cambiar `POSTGRES_PASSWORD` no cambia la contraseña de un volumen existente.
- Un docente "imparte" una materia si alguna inscripción activa lo tiene en `id_docente`. Sin eso no ve prácticas ni grupos.
- Las funciones que usan varios servicios de `papeletas` van en archivos sin dependencias (`plazos.ts`): un import circular deja a Nest sin poder inyectarlos.
- Para leer el hash usa `useHash` o `useRuta`. Un listener propio puede perder el evento si se registra durante el redibujado.
- Las suites e2e comparten base: `maxWorkers` debe quedarse en 1.
- Revertir la migración borra papeletas, adeudos y auditoría.
