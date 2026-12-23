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
| `npm run test:e2e` | Pruebas con PostgreSQL real |

`test:e2e` **borra y recrea** la base `DB_DATABASE_TEST` (por defecto `motpi_test`). Rechaza nombres que no terminen en `_test`.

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
| `papeletas` | Alumno: catálogo, papeletas, comprobante y adeudos. Almacén: entrega y devolución |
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
| `GET /papeletas/:id/comprobante` | Datos del ticket y JWT de entrega |
| `GET /adeudos` | Adeudos y retrasos |

Cuerpo de `validar` y de `POST /papeletas`:

```json
{
  "idPractica": "uuid",
  "idDocente": "uuid",
  "fechaEntrega": "2026-03-04T16:00:00Z",
  "articulos": [{ "tipo": "REACTIVO", "id": "uuid", "cantidad": 50 }]
}
```

## Endpoints del almacén

Prefijo `/api/v1/almacen`. Requieren `ENCARGADO_LABORATORIO` o `ADMINISTRADOR_SISTEMA`. Son el contrato para la interfaz del encargado.

| Método y ruta | Función |
|---|---|
| `POST /papeletas/:id/preparar` | Pasa a charola de preparación |
| `POST /papeletas/entregar` | `{ token }`: verifica huella, consume el `jti` y descuenta existencias |
| `POST /papeletas/:id/devolver` | Condición de cada material; genera adeudos |
| `POST /adeudos/:id/liquidar` | Cierra el adeudo y regresa el material a disponible |

## Reglas del motor

Están en `src/motpi-engine/politicas/reglas-alumno.ts`. Se evalúan todas, para que el alumno vea todos los motivos a la vez.

| Código | Regla |
|---|---|
| `ROL_ALUMNO` | Solo alumnos envían papeletas |
| `CONDICION_ACADEMICA` | Debe ser `REGULAR` (heredada del préstamo de equipos) |
| `PRACTICA_Y_DOCENTE` | Práctica y docente corresponden a la inscripción |
| `HORARIO_CARRERA` | Tecnólogo 07:30–14:30; Ingeniero 15:00–20:00 |
| `ANTICIPACION_24H` | 24 h, salvo que todo sea de entrega inmediata |
| `NO_DUPLICIDAD` | Una papeleta por alumno y práctica |
| `EXCLUSIVO_DOCENTE` | Bloquea material exclusivo |
| `DISPONIBILIDAD` | Existencias suficientes de todo lo pedido |
| `PAPELETA_INMUTABLE` | Sin cambios después del envío |
| `ESTADO_ENTREGABLE`, `TOLERANCIA_15_MIN`, `IDENTIDAD_VERIFICADA` | Al entregar |

**Interpretaciones por confirmar con la institución**

- El horario se aplica a la **hora de entrega programada**, no a la hora en que se envía el formulario.
- Una papeleta denegada o cancelada puede volver a solicitarse; una ya devuelta, no.
- Tener adeudos genera una alerta, pero **no bloquea** nuevas papeletas.
- La decisión `PERMITIDO` autoriza directamente. `PENDIENTE` está reservado para un futuro visto bueno del docente.

**Agregar una regla:** añade un objeto `ReglaPapeleta` a `REGLAS_ALUMNO` y su prueba en `reglas-alumno.spec.ts`. Debe ser una función pura.

## Estados

```
PERMITIDO → AUTORIZADA → EN_PREPARACION → ENTREGADA → DEVUELTA
                 └──────────────┴→ CANCELADA_TOLERANCIA
DENEGADO  → DENEGADA
```

Una papeleta con solo consumibles termina en `ENTREGADA`.

## Garantías de consistencia

- **Consumo único:** `UPDATE ... WHERE jti = … AND estado = 'ISSUED'` dentro de la transacción de entrega. El JWT vence con la tolerancia. El endpoint público `motpi/consume-token` no acepta papeletas.
- **Existencias:** al autorizar se aparta; el lote físico se descuenta al entregar, para no contradecir a la báscula.
- **Duplicidad:** se bloquea la fila del alumno al evaluar, con un índice único como respaldo.
- **Inmutabilidad:** un trigger rechaza cambios en `detalle_papeleta`.
- **Auditoría:** `auditoria_motpi` guarda entradas, reglas y decisión de cada evaluación, aunque no genere solicitud.
- **Huella:** se guarda el resultado, nunca la huella. `LectorHuellaSimulado` **no comprueba identidad**; sus registros llevan `simulada = true`.

## Pendiente

- Reemplazar el lector simulado (`LectorHuella` en `papeletas.module.ts`).
- DTO validados en `POST /reactivos` y `POST /lotes`, que hoy aceptan `any`.
- Corregir los errores de lint de los módulos anteriores.
- Cotejar las fichas GHS del seed con las hojas de seguridad del proveedor.
