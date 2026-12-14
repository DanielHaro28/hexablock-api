# ARQ-04 — Modelo de datos del servidor (Paso 5)

| Campo | Valor |
|---|---|
| Estado | Borrador para revisión del equipo, basado en D-27, D-45, D-47 a D-50 |
| Fecha | 2026-11-19 |
| Repositorio | `hexablock-api` (`docs/architecture/ARQ-04-API-DATOS.md`) |
| Parte de | `ARQ-01-API-GENERAL.md` §6 (resumen) y `ARQ-03-API-DETALLE.md` (puertos) |
| Contrato | `docs/contracts/` (`openapi.yaml` y esquemas JSON) |
| Diagrama | `docs/diagrams/datos.mmd` → `datos.png` |

## 1. Tablas

![Modelo de datos del servidor](../diagrams/datos.png)

| Tabla | Una fila por | Para qué |
|---|---|---|
| `users` | cuenta | Correo y nombre visible únicos sin distinguir mayúsculas (`citext`); contraseña con argon2id (SEC-WEB-04); rol `USER` o `ADMIN` (el admin inicial sale de un *seed*, SEC-API-05) |
| `progress` | usuario y `gameId` | La "entrada de progreso por usuario y por variante" del enunciado §5.2 (D-27). `sections` es el JSON de `progress.schema.json`: una sección por figura, con forma `highScore` o `levels` (D-45) |
| `best_attempts` | usuario, `gameId`, figura y nivel | El mejor intento con columnas, para ordenar el ranking sin abrir el JSON. El récord de Lines y Merge usa `level_id = ''` (vacío) para que la clave única funcione: en PostgreSQL dos `NULL` no chocan. Las columnas `ranked_*` guardan aparte el **resultado sin poderes** (RN-COM-116), el único que lee el ranking (RN-COM-100); están vacías si el nivel se completó solo con poderes o el récord solo se alcanzó con ellos |
| `levels` | nivel | El nivel completo y validado en `data`; `(change_xid, change_seq)` es el orden visible de cambio que codifica el cursor de descarga (D-48) |
| `user_level_entitlements` | usuario, `gameId`, figura y nivel | Derechos adquiridos de miel y logros (`variant` y `orders`) preservados cuando se actualiza la definición de un nivel ya completado (RN-COM-74, RN-ECO-12, RN-ECO-14) |
| `spend_entries` | usuario y entrada de gasto | El historial de gastos de la cartera (RN-ECO-20): solo se agregan filas, nunca se cambian ni se borran. La miel ganada **no** se guarda: se calcula con el progreso cada vez (RN-ECO-10, 31). Diseño en §7; migración `20261210215545_add_spend_entries` (ECO-03) |

## 2. Esquema Prisma

El esquema vigente está en `prisma/schema.prisma`; esto es un resumen. Con Prisma ORM 7 (D-89) la URL de la base **ya no va en el esquema**: la lee `prisma.config.ts` para las migraciones, y la aplicación crea el cliente con un adaptador (`@prisma/adapter-pg`). La extensión `citext` y la secuencia de `change_seq` se crean en el SQL de la migración inicial, no en el esquema.

```prisma
generator client {
  provider     = "prisma-client"
  output       = "../src/prisma/generated"
  moduleFormat = "esm"
}

datasource db {
  provider = "postgresql"
}

enum Role {
  USER
  ADMIN
}

model User {
  id           String        @id @default(uuid()) @db.Uuid
  email        String        @unique @db.Citext
  passwordHash String        @map("password_hash")
  displayName  String        @unique @map("display_name") @db.Citext
  role         Role          @default(USER)
  createdAt    DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  progress          Progress[]
  bestAttempts      BestAttempt[]
  spendEntries      SpendEntry[]
  levelEntitlements UserLevelEntitlement[]

  @@map("users")
}

model Progress {
  userId    String   @map("user_id") @db.Uuid
  gameId    String   @map("game_id")
  sections  Json
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([userId, gameId])
  @@map("progress")
}

model BestAttempt {
  id         String   @id @default(uuid()) @db.Uuid
  userId     String   @map("user_id") @db.Uuid
  gameId     String   @map("game_id")
  topology   String
  levelId    String   @default("") @map("level_id")
  stars      Int?
  timeMs     Int?     @map("time_ms")
  moves      Int?
  score      Int?
  achievedAt DateTime @map("achieved_at") @db.Timestamptz(3)
  // Resultado sin poderes (RN-COM-116, ECO-04): todas vacías si no hay
  rankedStars      Int?      @map("ranked_stars")
  rankedTimeMs     Int?      @map("ranked_time_ms")
  rankedMoves      Int?      @map("ranked_moves")
  rankedScore      Int?      @map("ranked_score")
  rankedAchievedAt DateTime? @map("ranked_achieved_at") @db.Timestamptz(3)
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, gameId, topology, levelId])
  @@index([gameId, topology, levelId])
  @@map("best_attempts")
}

model Level {
  id          String   @id
  gameId      String   @map("game_id")
  topology    String
  order       Int
  version     Int
  data        Json
  changeSeq   BigInt               @unique @default(autoincrement()) @map("change_seq")
  changeXid   Unsupported("xid8")  @default(dbgenerated("pg_current_xact_id()")) @map("change_xid")
  publishedAt DateTime             @default(now()) @map("published_at") @db.Timestamptz(3)
  updatedAt   DateTime             @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@index([gameId, topology, changeSeq])
  @@index([gameId, topology, changeXid, changeSeq])
  @@map("levels")
}

model UserLevelEntitlement {
  userId    String   @map("user_id") @db.Uuid
  gameId    String   @map("game_id")
  topology  String
  levelId   String   @map("level_id")
  variant   Json
  orders    Int[]
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([userId, gameId, topology, levelId])
  @@map("user_level_entitlements")
}
```

Notas:
- `change_seq` y `change_xid` toman su valor en PostgreSQL en cada `INSERT` y `UPDATE`: en `INSERT` por los valores por defecto (`nextval('levels_change_seq')` y `pg_current_xact_id()`), y en `UPDATE` mediante el *trigger* `BEFORE UPDATE` (`levels_set_change_seq`). La aplicación nunca escribe estos campos.
- `user_level_entitlements` conserva el máximo de los campos enteros positivos de `variant` y los `orders` históricos de los usuarios que ya habían completado un nivel cuando una actualización (`PUT` o semilla) reduce esos campos o cambia `order`. Así `WalletCalculator` y `rewardOf` mantienen la monotonía de la miel y los logros ya obtenidos (RN-COM-74, RN-ECO-12, RN-ECO-14) sin cambiar `D-274` ni el contrato HTTP.
- `gameId` y `topology` son `text` y no `enum` de PostgreSQL. La lista cerrada vive en el contrato (`common.schema.json`) y la valida el `ValidationPipe`. Así, agregar una variante o una figura no exige una migración (EXTENSIBILITY.md).
- Ninguna consulta de un usuario usa un id que venga de la URL o del cuerpo. El `userId` siempre sale del `sub` del JWT (SEC-API-01).
- **Resultado sin poderes (ECO-04, D-265).** La migración `20261210224146_ranked_results` agrega las columnas `ranked_*` y **copia** en ellas los récords y mejores intentos que ya estaban guardados, porque antes no había poderes: todos se lograron sin ellos y siguen contando para el ranking. El JSON de `progress` no se toca: una sección sin `ranked` ya quiere decir que sus resultados son también los sin poderes (`progress.schema.json`). Una prueba de integración corre la copia de la migración (`test/integration/prisma/data-model.spec.ts`).

## 3. Sincronizar el progreso (`PUT /v1/me/progress/{gameId}`)

Todo ocurre en **una transacción** (`SyncProgressUseCase`):

1. Se valida el cuerpo contra `progressUpdate`. Además se revisa que la forma de cada sección corresponda al `gameId` de la ruta (`highScore` para Lines y Merge, `levels` con intentos de Fit o de Sort) → si no, `400 validation-failed`. También, que cada nivel del resultado sin poderes (`ranked.levels`) esté en `levels`: un resultado sin poderes es un resultado, así que su nivel está completado (RN-COM-116) → si no, `400 validation-failed` con el puntero al nivel y el código `rn-com-116`. La plausibilidad del paso 2 se revisa también en los resultados sin poderes.
2. **Plausibilidad (RN-COM-108):**
   - cada `levelId` existe y es de ese `gameId` y de esa figura (o `any`, en Sort). La API conoce también los 33 niveles incluidos en el APK porque el *seed* los publica (D-61, §5);
   - las estrellas están entre 1 y 3;
   - el puntaje está entre 0 y el tope de la variante, que se configura con `SCORE_CAP_HEXA_LINES`, `SCORE_CAP_HEXA_MERGE` y `SCORE_CAP_HEXA_SORT` (enteros desde 1, validados al arrancar; `DEPLOY.md` §3);
   - `achievedAt` no está en el futuro (con 5 minutos de tolerancia por relojes desfasados).

   Si algo falla → `400 implausible-result`, y no se guarda nada.
3. Dentro de la transacción, `SyncProgressUseCase` toma primero un bloqueo compartido sobre las filas de los niveles sincronizados (`SELECT id FROM levels WHERE id = ANY($1::text[]) ORDER BY id ASC FOR SHARE`) para coordinarse con `PUT /v1/levels/{id}` (`FOR UPDATE`) y evitar que una actualización concurrente del catálogo omita finalizaciones en curso al capturar `user_level_entitlements`. Después ejecuta `SELECT … FROM progress WHERE user_id = $1 AND game_id = $2 FOR UPDATE`. El bloqueo de la fila evita que dos teléfonos del mismo usuario, sincronizando a la vez, se pisen. Igualmente sería seguro reintentar, porque la consolidación da lo mismo sin importar el orden (RN-COM-84). Si el usuario del token ya no existe (se borró con el token aún vigente), PostgreSQL rechaza la fila por la clave foránea de `user_id` (`23503`); `PrismaTransactionRunner` lo traduce a `UnauthorizedError` y se responde `401 unauthorized` con `WWW-Authenticate: Bearer error="invalid_token"`, igual que un token que ya no sirve, en lugar de un `500`.
4. Se consolida sección por sección con lo recibido (RN-COM-83): unión de niveles, máximo del récord y mejor intento según el criterio de la variante. El empate final lo gana el `achievedAt` más antiguo. El **resultado sin poderes** (`ranked` de cada sección) se consolida aparte, con la misma regla (RN-COM-116). Una sección sin `ranked` cuenta como lograda sin poderes: así se lee el progreso de una app sin poderes, que sigue funcionando y contando para el ranking; y el servidor guarda y responde la sección sin `ranked` cuando es igual a sus resultados, así que una app sin poderes recibe lo mismo que antes.
5. `UPSERT` de la fila de `progress` y un solo `INSERT … ON CONFLICT (user_id, game_id, topology, level_id) DO UPDATE` con todas las filas de `best_attempts` de lo enviado, cada una con su resultado sin poderes en las columnas `ranked_*` (vacías si no lo hay), en lugar de un `UPSERT` por fila dentro de la transacción bloqueada. Las filas ya vienen consolidadas en el paso 4, así que la existente se reemplaza tal cual. Todos los valores van como parámetros (SEC-WEB-05).
6. Se responde el valor consolidado de **lo que se envió** (D-49), con el resultado sin poderes de esos mismos niveles.

`GET /v1/me/progress` lee las filas de `progress` del usuario. Las secciones salen tal cual están guardadas.

## 4. Ranking (`GET /v1/leaderboard/{gameId}`)

Todas las consultas filtran por `game_id` y `topology` y leen **solo el resultado sin poderes** (RN-COM-100, 116): las columnas `ranked_*`, con `ranked_achieved_at IS NOT NULL`. Un nivel completado solo con poderes no aparece en el ranking de ese nivel ni cuenta en el global, y un récord logrado con poderes no reemplaza al récord sin poderes. El orden final siempre se desempata por `ranked_achieved_at` y, al final, por `user_id`, así las posiciones son únicas y estables.

| Tipo | Filas | Orden |
|---|---|---|
| `highScore` (Lines, Merge) | `level_id = ''` | `ranked_score DESC, ranked_achieved_at ASC` (RN-COM-101, 105) |
| `fitLevel` | `level_id = $levelId` | `ranked_stars DESC, ranked_time_ms ASC, ranked_moves ASC, ranked_achieved_at ASC` (RN-COM-102, 105) |
| `sortLevel` | `level_id = $levelId` | `ranked_moves ASC, ranked_score DESC, ranked_achieved_at ASC` (RN-COM-103, 105) |
| `levelsGlobal` (Fit, Sort sin `levelId`) | `GROUP BY user_id` | `count(*) DESC`, `sum(ranked_stars) DESC` (solo Fit), `max(ranked_achieved_at) ASC` (RN-COM-104, 105) |

- La página usa `LIMIT`/`OFFSET` (D-46) en **una sola consulta**: `count(*) OVER ()` se calcula antes del `LIMIT`, así que cada fila trae el total del ranking. Una página vacía no trae ninguna fila con el total: si empieza en la primera posición, el ranking está vacío (total 0); si el `offset` pasó del final, una segunda consulta cuenta el total, que se sigue respondiendo bien. Solo ese caso raro cuesta dos consultas.
- La posición propia (`me`) se calcula con `ROW_NUMBER() OVER (…)` sobre el mismo orden, solo si llegó un token válido.
- Se une con `users` **solo** para traer `display_name`; el correo nunca entra en la consulta (SEC-API-03).
- El resultado se guarda en caché 30 segundos (D-42).

Para el tamaño del proyecto basta el índice `(game_id, topology, level_id)`. Con muchos jugadores se agregaría un índice por cada orden de la tabla.

## 5. Niveles (`GET /v1/levels`, `POST`, `PUT /v1/levels/{id}`)

- **Cursor compuesto y visibilidad transaccional (D-48, RN-COM-77):** el cursor es el par `(change_xid, change_seq)` del último cambio entregado, codificado en base64url (aceptando además cursores legados de solo `change_seq`). La consulta filtra siempre `change_xid < pg_snapshot_xmin(pg_current_snapshot())` y `(change_xid, change_seq) > ($xid, $seq) ORDER BY change_xid ASC, change_seq ASC LIMIT $limit`. `'any'` solo cuenta para Hexa Sort. Sin cursor se empieza desde `(0, 0)`. La respuesta siempre trae `nextCursor`: el último `(change_xid, change_seq)` de la página, o el mismo cursor si no hubo cambios.
- **Por qué `(change_xid, change_seq)` con `pg_snapshot_xmin`:** si una transacción A toma una secuencia menor pero tarda en confirmar y B confirma antes una secuencia mayor, un cursor basado solo en `change_seq` saltaría A definitivamente tras avanzar al cursor de B. Al filtrar `change_xid < pg_snapshot_xmin(pg_current_snapshot())`, la lectura nunca entrega cambios con `xid` igual o mayor a una transacción de escritura aún abierta, de modo que ningún cambio pendiente queda atrás.
- **Cómo resincronizar clientes que ya hayan omitido niveles:** en la app, limpiar el cursor guardado en `level_sync_cursors` para la `(gameId, topology)` afectada (o borrar las filas de esa tabla) y volver a llamar a `GET /v1/levels?gameId=…&topology=…` sin parámetro `cursor`. La descarga completa desde el inicio es segura e idempotente porque la app conserva el nivel de mayor `version` (RN-COM-72) y no borra progreso existente (RN-COM-73, RN-COM-74).
- **Publicar:** el nivel pasa por el esquema y por las reglas estructurales (D-19, RN-COM-76); la geométrica la revisa antes el validador de la app.
  - `POST` con un `id` existente → `409 level-exists`.
  - `PUT` con una `version` que no es mayor → `409 stale-version` (o `404 not-found` si no existe). En una transacción, se bloquea la fila con `SELECT … FROM levels WHERE id = $1 FOR UPDATE`, se verifica que `version` suba y, si retroceden campos enteros positivos de `variant` o cambia `order`, se guardan los derechos previos en `user_level_entitlements` antes del `UPDATE`.
  - El `id` del cuerpo distinto del de la ruta → `400 validation-failed`.
- **No hay borrado.** Un nivel publicado solo se actualiza (RN-COM-73, 74).
- **Niveles incluidos en el APK (D-61):** la fuente es `hexablock-app/app/assets/levels/`. La API guarda una copia en `prisma/seed/levels/`. Al arrancar, el contenedor corre `dist/seed.js` después de `prisma migrate deploy` y antes de la API: `PublishBundledLevelsUseCase` valida todos los niveles con el `LevelValidator` de LVL-02 antes de escribir (si uno falla, no publica ninguno y el contenedor no arranca), crea los que faltan y actualiza un nivel solo si el archivo trae una `version` mayor, así que nunca baja la versión que haya publicado un administrador. Correrlo de nuevo no cambia nada, ni el `change_seq`. El CI de la API compara la copia con la del repo de la app y falla si difieren, como el contrato (D-23) pero al revés.

## 6. Seguridad de los datos

| Riesgo | Medida |
|---|---|
| Robo de la base | Contraseñas con argon2id; ningún token se guarda (D-44: JWT sin refresh); correos solo en `users` |
| Enumeración por el ranking | El ranking solo expone `display_name`, que ya es público (RN-COM-106, 109) |
| Inyección | Prisma parametriza todo; las consultas con `ROW_NUMBER` usan `$queryRaw` con parámetros, nunca texto concatenado |
| Errores que filtran el esquema | El filtro global traduce los errores de Prisma (por ejemplo, `P2002` de clave única) a `409` o `500` sin nombres de tablas ni columnas (D-51, CWE-209) |
| Borrado de cuenta | `onDelete: Cascade` en `progress` y `best_attempts`. El endpoint de borrado no es parte del alcance; la cascada deja preparado el modelo |

## 7. Cartera de miel (`GET /v1/me/wallet`, `POST /v1/me/wallet/spends`, ECO-03)

Diseño del PR 1 de ECO-03; el modelo está en `prisma/schema.prisma` y su migración es `20261210215545_add_spend_entries` (PR 2).

```prisma
model SpendEntry {
  userId    String   @map("user_id") @db.Uuid
  id        String   @db.Uuid
  kind      String
  item      String
  jars      Int
  units     Int
  createdAt DateTime @map("created_at") @db.Timestamptz(3)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([userId, id])
  @@map("spend_entries")
}
```

Notas:
- **Clave `(user_id, id)`:** el `id` es el UUID que generó el teléfono (RN-ECO-20). Guardar por id hace idempotente el lote (RN-ECO-30, 32): una entrada que ya está se responde `accepted` y no se vuelve a escribir (`createMany` con `skipDuplicates`). La clave incluye al usuario para que el id de otra cuenta nunca choque ni se lea.
- **`kind`** es `purchase` o `power` y **`item`** el id del artículo o del poder; son `text`, no `enum`, por la misma razón que `game_id`: la lista cerrada vive en el contrato (`wallet.schema.json`) y en el catálogo. `jars` es lo pagado (0 si se usó el inventario) y `units` lo que suma o resta al inventario (−1 al usar un poder del inventario).
- **`created_at`** es la fecha del teléfono (RN-ECO-20), no la del servidor; el historial se devuelve ordenado por `created_at` y luego por `id`. Se responde en ISO 8601 UTC con milisegundos, la precisión de la columna: `…T15:00:00Z` vuelve como `…T15:00:00.000Z`, el mismo instante.
- **Solo se guardan entradas aceptadas** por `validateSpends` (RN-ECO-33). El saldo, lo gastado y el inventario no tienen columna: se calculan con `Wallet.of` sobre la miel ganada (`rewardOf` con el progreso consolidado, los niveles publicados y `prisma/seed/economy/economy.json`) y estas filas, con el catálogo de `prisma/seed/shop/catalog.json`. Las dos copias son idénticas byte a byte a las de la app (RN-TND-02, RN-ECO-11).
- **Concurrencia:** `RecordSpendsUseCase` valida y escribe en una transacción (`ISpendTransactionRunner`) que bloquea la fila del usuario en `users` (`SELECT … FOR UPDATE`), para que dos lotes a la vez no acepten dos compras del mismo tema o avatar (RN-TND-12). A diferencia de `progress`, no hace falta crear la fila antes de bloquearla: la cuenta del token siempre la tiene. La miel ganada se calcula después, fuera de esa transacción, para no alargar el bloqueo (el progreso solo mejora, RN-ECO-12); `WalletCalculator` lee `user_level_entitlements` y `levels` juntos dentro de una transacción `REPEATABLE READ` (`PrismaRewardSnapshotReader`) para que una actualización concurrente del catálogo nunca mezcle derechos previos con la definición nueva.
- **Borrado de cuenta:** `onDelete: Cascade`, como `progress` y `best_attempts`.
