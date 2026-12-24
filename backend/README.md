# Backend de MOTPI

API en NestJS 11 y TypeORM sobre PostgreSQL. Para levantarla, consulta el [README principal](../README.md#levantar-el-entorno).

## Comandos

| Comando | Uso |
|---|---|
| `npm run start:dev` | Servidor con recarga |
| `npm run build` | Compilar a `dist` |
| `npm run migration:run` / `:show` / `:revert` | Migraciones |
| `npm run seed` | Datos de demostración; se puede repetir |
| `npm test` | Pruebas unitarias, sin base de datos |
| `npm run test:e2e` | Pruebas de alumno, docente y almacén con PostgreSQL real |

`test:e2e` **recrea** la base `DB_DATABASE_TEST` (por defecto `motpi_test`) y la elimina al terminar. Rechaza nombres que no terminen en `_test`.

## Variables de entorno

| Variable | Uso |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` | Conexión |
| `DB_SYNCHRONIZE` | Sincroniza tablas con entidades al arrancar; solo `false` lo apaga |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Las lee Docker; se derivan de las `DB_*` |
| `AUTH_JWT_SECRET` | Firma de la sesión |
| `JWT_SECRET`, `JWT_ISSUER` | Firma y emisor del token de autorización |
| `SEED_DEMO_PASSWORD` | Contraseña de las cuentas demo (opcional) |
| `DB_DATABASE_TEST` | Base de `test:e2e` (opcional) |
| `MOTPI_ALLOW_TEST_CLOCK`, `MOTPI_TEST_HOUR` | Reloj de prueba; solo afecta al préstamo de equipos |

## Módulos

| Módulo | Responsabilidad |
|---|---|
| `auth` | Login, guards y roles |
| `academico` | Materias, inscripciones (con docente) y prácticas |
| `motpi-engine` | Reglas, tokens `jti` y auditoría |
| `papeletas` | Alumno y docente: catálogo, papeletas, comprobante y adeudos. Docente: prácticas, grupos y revisión. Almacén: entrega y devolución |
| `materiales` | Material por cantidad |
| `reactivos`, `lotes`, `pesajes`, `movimientos` | Almacén químico |
| `inventario`, `prestamos` | Equipo único con número de serie (flujo anterior) |

## Endpoints del alumno

Prefijo `/api/v1/alumno`. Requieren rol `ALUMNO` y solo dan acceso a datos propios.

| Método y ruta | Función |
|---|---|
| `GET /perfil` | Perfil, docentes y reglas vigentes |
| `GET /practicas` | Prácticas de sus materias |
| `GET /catalogo` | Artículos con disponibilidad, seguridad y lotes |
| `GET /catalogo/qr/:codigo` | Artículo por código QR |
| `POST /papeletas/validar` | Evalúa sin guardar la papeleta; sí audita |
| `POST /papeletas` | Evalúa y registra; responde 201 aunque se deniegue |
| `GET /papeletas`, `GET /papeletas/:id` | Seguimiento |
| `PATCH /papeletas/:id` | Siempre 422: la papeleta es inmutable |
| `GET /papeletas/:id/comprobante` | Datos del ticket |
| `GET /adeudos` | Adeudos propios |

Cuerpo de `validar` y de `POST /papeletas`:

```json
{
  "idPractica": "uuid",
  "idDocente": "uuid",
  "fechaEntrega": "2026-03-04T16:00:00Z",
  "articulos": [{ "tipo": "REACTIVO", "id": "uuid", "cantidad": 50 }]
}
```

## Endpoints del docente

Prefijo `/api/v1/docente`. Requieren rol `DOCENTE`.

| Método y ruta | Función |
|---|---|
| `GET /perfil`, `GET /grupos` | Materias que imparte y alumnos, con préstamos y adeudos |
| `GET /practicas`, `POST /practicas`, `PATCH /practicas/:id` | Prácticas de sus materias; se desactivan, no se borran |
| `GET /revisiones` | Papeletas de sus alumnos, sin el `jti` |
| `POST /revisiones/:id/aprobar` | Visto bueno: autoriza y emite el token |
| `POST /revisiones/:id/rechazar` | `{ motivo }`: deniega y libera el material |
| `/catalogo`, `/papeletas`, `/adeudos` | Igual que el alumno, para sus propias papeletas (sin `PATCH`) |

En sus papeletas no se envía `idDocente`: el responsable es él mismo.

## Endpoints del almacén

Prefijo `/api/v1/almacen`. Requieren `ENCARGADO_LABORATORIO` o `ADMINISTRADOR_SISTEMA`. Ninguna respuesta incluye el `jti` de una papeleta sin entregar.

| Método y ruta | Función |
|---|---|
| `GET /papeletas` | Papeletas por entregar |
| `POST /papeletas/:id/preparar` | Pasa a charola de preparación |
| `POST /usuarios/:id/huella` | Registra la huella de quien no la tiene; no la reemplaza |
| `POST /papeletas/:id/entregar` | Verifica huella, consume el `jti`, descuenta existencias y fija los plazos |
| `GET /prestamos?estado=ACTIVO\|DEVUELTO` | Préstamos vigentes, o los últimos 100 devueltos |
| `POST /papeletas/:id/devolver` | Recibe todo o una parte; genera adeudos |
| `GET /adeudos` | Adeudos de todas las personas |
| `POST /adeudos/:id/liquidar` | `{ nota }`: cierra el adeudo y regresa el material a disponible |

Cuerpo de `devolver`; lo que no se declare queda pendiente:

```json
{
  "articulos": [
    {
      "idDetalle": "uuid",
      "buenas": 1, "sucias": 0, "danadas": 1, "perdidas": 0,
      "observaciones": "Obligatorias si hay daños o pérdidas"
    }
  ]
}
```

### Estados de cada pieza

| Captura | Estado | Adeudo |
|---|---|---|
| (sin declarar) | `PENDIENTE` | `NO_DEVUELTO`, al vencer su plazo |
| `buenas` | `DEVUELTO_OK` | |
| `sucias` | `SIN_LIMPIAR` | `LIMPIEZA` |
| `danadas` | `CON_DAÑO` | `DANO` |
| `perdidas` | `PERDIDO` | `PERDIDA` |

### Plazos y adeudos

- Cada material guarda su plazo al entregarse (`fecha_limite_devolucion`), de hasta 72 h. El préstamo muestra el más próximo de lo que falta.
- Al vencer se crea un adeudo `NO_DEVUELTO` por material. Se ajusta con cada devolución parcial y se cierra al entregar todo.
- `LIMPIEZA`, `DANO` y `PERDIDA` nacen en la revisión y los liquida el encargado.
- Los consumibles no se devuelven ni generan adeudo.
- Cada adeudo generado queda en la bitácora con su justificación.

## Reglas del motor

Están en `src/motpi-engine/politicas`. Se evalúan todas las que aplican al rol, para mostrar todos los motivos a la vez.

| Código | Regla |
|---|---|
| `ROL_SOLICITANTE` | Solo alumnos y docentes envían papeletas |
| `CONDICION_ACADEMICA` | Alumno: debe ser `REGULAR` (heredada del préstamo de equipos) |
| `PRACTICA_Y_DOCENTE` | Alumno: práctica y docente corresponden a la inscripción |
| `HORARIO_CARRERA` | Alumno: Tecnólogo 07:30–14:30; Ingeniero 15:00–20:00 |
| `PRACTICA_IMPARTIDA` | Docente: la práctica es de una materia que imparte |
| `ANTICIPACION_24H` | 24 h, salvo que todo sea de entrega inmediata |
| `NO_DUPLICIDAD` | Alumno: una por práctica. Docente: una por práctica, fecha y hora |
| `EXCLUSIVO_DOCENTE` | Bloquea material exclusivo a los alumnos |
| `DISPONIBILIDAD` | Existencias suficientes de todo lo pedido |
| `PAPELETA_INMUTABLE` | Sin cambios después del envío |
| `DOCENTE_RESPONSABLE`, `PENDIENTE_DE_REVISION` | Al dar el visto bueno |
| `ESTADO_ENTREGABLE`, `TOLERANCIA_15_MIN`, `IDENTIDAD_VERIFICADA` | Al entregar |
| `PERSONAL_ALMACEN` | Solo el almacén prepara, recibe y liquida |
| `PAPELETA_AUTORIZADA` | Al preparar |
| `PRESTAMO_ACTIVO`, `CONSUMIBLES_EXCLUIDOS`, `CANTIDAD_PENDIENTE` | Al devolver |
| `CONSUMO_AUTORIZADO`, `CAUSA_DE_ADEUDO` | Al generar un adeudo |
| `ADEUDO_LIQUIDABLE` | Al liquidar |

**Interpretaciones por confirmar con la institución**

- El horario se aplica a la **hora de entrega programada**, no a la hora en que se envía el formulario.
- Una papeleta denegada o cancelada puede volver a solicitarse; una ya devuelta, no.
- Tener adeudos genera una alerta, pero **no bloquea** nuevas papeletas.
- El visto bueno es **opcional por práctica** y está desactivado por defecto: sin él, `PERMITIDO` autoriza directamente.
- El docente no tiene horario por carrera, pero **sí** cumple las 24 h de anticipación.
- Las prácticas son comunes a todos los docentes de la materia.

**Agregar una regla:** añade un objeto `ReglaPapeleta` a `REGLAS_ALUMNO`, `REGLAS_DOCENTE` o `REGLAS_ALMACEN`, con su prueba. Usa `roles` si no aplica a todos. Debe ser una función pura.

## Estados

```
PERMITIDO → [PENDIENTE] → AUTORIZADA → EN_PREPARACION → ENTREGADA → DEVUELTA
                 │             └──────────────┴→ CANCELADA_TOLERANCIA
                 ├→ DENEGADA (rechazo del docente)
                 └→ CANCELADA_TOLERANCIA (sin respuesta)
DENEGADO  → DENEGADA
```

`PENDIENTE` solo ocurre si la práctica exige visto bueno: el material queda apartado, pero no hay token hasta que el docente aprueba.

Una papeleta con solo consumibles termina en `ENTREGADA`.

## Garantías de consistencia

- **Consumo único:** `UPDATE ... WHERE jti = … AND estado = 'ISSUED'` dentro de la transacción de entrega. El JWT de una papeleta nunca sale del servidor. El endpoint público `motpi/consume-token` no acepta papeletas.
- **Existencias:** al autorizar se aparta; el lote físico se descuenta al entregar, para no contradecir a la báscula.
- **Duplicidad:** se bloquea la fila del alumno al evaluar, con un índice único como respaldo.
- **Inmutabilidad:** un trigger rechaza cambios en `detalle_papeleta`.
- **Auditoría:** `auditoria_motpi` guarda entradas, reglas y decisión de cada evaluación, aunque no genere solicitud.
- **Devoluciones:** se bloquea el préstamo, así dos registros simultáneos no reciben las mismas piezas. Un índice único evita duplicar `NO_DEVUELTO`.
- **Huella:** se guarda el resultado, nunca la huella. `LectorHuellaSimulado` **no comprueba identidad**; sus registros llevan `simulada = true`.

## Pendiente

- Reemplazar el lector simulado (`LectorHuella` en `papeletas.module.ts`).
- DTO validados en `POST /reactivos` y `POST /lotes`, que hoy aceptan `any`.
- Corregir los errores de lint de los módulos anteriores.
- Cotejar las fichas GHS del seed con las hojas de seguridad del proveedor.
