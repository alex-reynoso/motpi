# MOTPI — Motor de Políticas Institucionales

Autoriza el uso de recursos según quién los pide, qué pide, para qué y en qué circunstancias. Esta versión se aplica al almacén de química y laboratorio.

La rama `dev/alumnos` cubre los roles **Alumno** y **Docente**, y la **entrega y devolución** a cargo del encargado.

## Arquitectura en 5 capas

| Capa | Tecnología | Ubicación |
|---|---|---|
| 1. Vista | Vite + React + TypeScript | `frontend/src` |
| 2. Controladores | NestJS | `backend/src/**/*.controller.ts` |
| 3. Servicios | NestJS | `backend/src/**/*.service.ts` |
| 4. Motor de políticas | TypeScript puro + auditoría y tokens | `backend/src/motpi-engine` |
| 5. Persistencia | PostgreSQL 17 en Docker | `backend/src/migrations`, `docker-compose.yml` |

El motor recibe `Sujeto + Recurso + Acción + Contexto` y devuelve una decisión con su justificación. No consulta la base de datos: los servicios reúnen los datos, y por eso cada regla se prueba de forma aislada.

## Levantar el entorno

Requisitos: Node.js 22 o posterior y Docker.

La primera vez, copia las plantillas y reemplaza sus valores de ejemplo:

| Copia | A | Contiene |
|---|---|---|
| `backend/.env.template` | `backend/.env` | Base de datos, secretos JWT y contraseña demo |
| `frontend/.env.template` | `frontend/.env` | URL de la API |

`docker-compose.yml` lee `backend/.env`, así que las credenciales de la base se escriben una sola vez. Los `.env` no se suben al repositorio.

```bash
docker compose up -d                              # PostgreSQL

cd backend && npm install && npm run start:dev    # http://localhost:3000; crea las tablas
cd backend && npm run seed                        # en otra terminal: datos demo, opcional
cd frontend && npm install && npm run dev         # http://localhost:5173
```

PostgreSQL solo toma las credenciales al crear su volumen. Para cambiarlas o empezar de cero, `docker compose down -v` **borra todos los datos** y `docker compose up -d` lo crea de nuevo.

### Antes de producción

- `DB_SYNCHRONIZE=false`: con `true`, TypeORM ajusta las tablas en cada arranque y puede borrar columnas con datos. Las migraciones se ejecutan con `npm run migration:run`.
- Secretos JWT aleatorios y distintos: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

Cuentas del seed: `tecnologo@motpi.test`, `ingeniero@motpi.test`, `docente1@motpi.test`, `docente2@motpi.test`, `encargado@motpi.test` y `administrador@motpi.test`. Si alguno de esos correos ya existía, conserva su contraseña. La contraseña es `SEED_DEMO_PASSWORD` o, si se deja vacía, la definida en `backend/src/seeds/seed-alumnos.ts`.

## Qué está desarrollado

- **Acceso:** sesión JWT con `jti`, permisos por rol, perfil con número de registro, carrera, docentes y condición académica.
- **Catálogo:** reactivos y materiales, alertas de existencias, búsqueda por código QR, ficha GHS y lotes en orden FEFO o FIFO.
- **Papeleta digital:** evaluación mientras se captura, con el resultado de cada regla.
- **Políticas:** horario por carrera, 24 h de anticipación, no duplicidad, exclusivos de docente, disponibilidad, inmutabilidad y tolerancia de 15 min.
- **Trazabilidad:** auditoría de cada evaluación y token de un solo uso.
- **Seguimiento:** estados, comprobante de 80 mm, préstamos, devoluciones y adeudos.
- **Docente:** prácticas de sus materias, visto bueno opcional por práctica, grupos con préstamos y adeudos, y papeletas propias con material exclusivo.
- **Entrega y devolución:** entrega con verificación de huella, inspección de limpieza e integridad, devoluciones parciales, plazo por material, adeudos automáticos al vencer y su liquidación.
- **Almacén químico:** reactivos, lotes, pesajes y movimientos (fase anterior).

## Qué falta

El avance de los 47 requerimientos está en el [checklist de CLAUDE.md](CLAUDE.md#checklist-de-requerimientos-funcionales-47-total). En resumen:

| Área | Pendiente |
|---|---|
| Encargado | Charolas de colores, preparación entre turnos y responsables |
| Director / Administrador | Reportes, usuarios, asignación de docentes a grupos, políticas editables, consulta de auditoría |
| Hardware | Báscula, lector de huella (hoy simulado) e impresora de tickets directa |
| Alumno y Docente | Cancelar una papeleta, lectura de QR con cámara, notificaciones |
| Seguridad | Cierre de sesión en servidor usando el `jti` de sesión, límite de intentos de acceso |

## Más documentación

- [backend/README.md](backend/README.md): módulos, endpoints y reglas.
- [frontend/README.md](frontend/README.md): vistas y componentes.
- [CLAUDE.md](CLAUDE.md): memoria operativa para agentes de IA.
