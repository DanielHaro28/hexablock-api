# Estrategia de pruebas — API (Paso 6)

| Campo | Valor |
|---|---|
| Estado | Decidida por el equipo (D-56 a D-59, 20-11) |
| Fecha | 2026-11-20 |
| Repositorio | `hexablock-api` (`docs/testing/ESTRATEGIA-PRUEBAS.md`) |
| Par | `hexablock-app/docs/testing/ESTRATEGIA-PRUEBAS.md` (misma estructura) |
| Enunciado | §3.6 (casos de prueba), §7.3 (pruebas del código generado por IA) |
| Herramientas | Jest, Supertest, `jest-openapi` o Ajv con los esquemas del contrato (ADR-001 §2.2) |

## 1. Qué pide el enunciado y dónde se cumple

| Pide (§3.6) | Cómo se cumple | Sección |
|---|---|---|
| Probar cada entidad, caso de uso y servicio de forma aislada | Pruebas unitarias de `domain/` y `application/` con dobles (D-56) | §3, §4 |
| *Mocks* o *stubs* para repositorios y servicios externos | *Fakes* en memoria por defecto; `jest.fn()` solo para verificar llamadas | §4 |
| AAA y `should_[resultado]_when_[condición]` | Convención obligatoria | §5 |
| Integración: casos de uso con repositorios reales en una base en memoria | PostgreSQL real con los datos en `tmpfs` (RAM) (D-57) | §3, §9 |
| Endpoints con clientes HTTP de prueba, incluido el filtro por `gameId` | Supertest contra la app NestJS completa | §3 |
| Flujos completos de guardar y recuperar progreso, por variante | Un flujo e2e por cada `gameId` | §3 |
| Contrato (Pact o equivalente) | Cada respuesta e2e se valida contra `openapi.yaml`; `check_contracts.py` en CI (D-23) | §3 |
| Pruebas en CI en cada PR | Workflow de GitHub Actions | §9 |

## 2. Pirámide

| Nivel | Carpeta | Base de datos | Qué prueba |
|---|---|---|---|
| Unitarias | `test/unit/` | Ninguna | Dominio (consolidación, ranking, plausibilidad, validador de niveles), casos de uso, aspectos, filtro de errores |
| Integración | `test/integration/` | PostgreSQL en `tmpfs` | Repositorios Prisma, transacción de sincronización, consultas del ranking, cursor de niveles |
| End-to-end | `test/e2e/` | PostgreSQL en `tmpfs` | Cada endpoint por HTTP con Supertest, seguridad y contrato |

## 3. Qué se prueba en cada parte

| Parte | Tipo | Qué se prueba | Dobles |
|---|---|---|---|
| `progress/domain` | Unitaria | `ProgressConsolidator` con **E-COM-2**: unión, mejor intento por variante, mismo resultado en cualquier orden, al repetir y con envío parcial (RN-COM-83, 84; D-49) | — |
| `leaderboard/domain` | Unitaria | Las 4 `IRankingPolicy` con **E-COM-3** y sus desempates (RN-COM-101 a 105) | — |
| `progress/domain` | Unitaria | `IPlausibilityPolicy`: estrellas fuera de 1–3, puntaje sobre el tope, `achievedAt` en el futuro, nivel inexistente → `implausible-result` (RN-COM-108) | `FakeClock`, `InMemoryLevelCatalog` |
| `levels/domain` | Unitaria | `LevelValidator`: reglas estructurales (RN-HF-12 a–e y g, RN-HS-12; D-19) con **E-HF-NIVEL** y sus variantes rotas | — |
| `*/application` | Unitaria | Cada caso de uso de ARQ-03-API §3 | *Fakes* de los puertos (§4) |
| Aspectos | Unitaria | `LoggingAspect` redacta contraseña y token; `MetricsAspect` mide; `CacheAspect` guarda 30 s y se invalida (D-42) | `RecordingLogger`, `jest.fn()` |
| Filtro global de errores | Unitaria | Cada error de la tabla de ARQ-03-API §2 sale como Problem Details con su `code`, sin `stack` ni valores enviados (D-51) | — |
| Repositorios Prisma | Integración | Guardar y leer de verdad; clave única de `best_attempts` con `level_id` vacío; `citext` en correo y nombre visible | PostgreSQL en `tmpfs` |
| Sincronización | Integración | **Dos sincronizaciones simultáneas** del mismo usuario no pierden progreso (`FOR UPDATE`, ARQ-04-API §3) | PostgreSQL en `tmpfs` |
| Cursor de niveles | Integración | Páginas de 100, sin repetir ni saltar niveles; un cambio aparece en la siguiente consulta; `any` solo para Sort (D-48) | PostgreSQL en `tmpfs` |
| Endpoints | E2E | Cada operación de `openapi.yaml`, con sus respuestas correctas y de error; el filtro por `gameId` (§3.6 del enunciado) | App NestJS completa |
| Flujo por variante | E2E | **Por cada `gameId`**: registrarse → `PUT /v1/me/progress/{gameId}` → `GET /v1/me/progress` → `GET /v1/leaderboard/{gameId}` → el progreso y la posición coinciden | App completa |
| Seguridad | E2E | Las pruebas de SECURITY-BASELINE: el `userId` sale solo del JWT (SEC-API-01); `role` en el cuerpo → 400 (SEC-API-03); 401 con `WWW-Authenticate`; 429 con `Retry-After`; un 500 no tiene `stack`; un 400 no repite la contraseña; contraseña de 14 caracteres → `too-short` (D-52) | App completa |
| Contrato | E2E + estática | **Cada respuesta e2e se valida contra `openapi.yaml`** (`jest-openapi`); `check_contracts.py` pasa; los ejemplos del contrato se usan como datos de prueba | — |

## 4. Dobles de prueba (D-56)

**Por defecto, *fakes* y *stubs* escritos a mano**, en `test/support/`.

| Puerto (ARQ-03-API §3) | Doble | Tipo |
|---|---|---|
| `IUserRepository`, `IProgressRepository`, `IBestAttemptReader`, `ILevelRepository`, `ILevelCatalog` | `InMemoryUserRepository`, `InMemoryProgressRepository`, `InMemoryBestAttemptReader`, `InMemoryLevelRepository`, `InMemoryLevelCatalog` | *Fake* |
| `ITransactionRunner` | `InMemoryTransactionRunner` (ejecuta la función sin transacción y guarda lo que la unidad de trabajo escribió) | *Fake* |
| `ISpendHistory`, `ISpendTransactionRunner` | `InMemorySpendStore` (el historial de cada usuario; la unidad de trabajo escribe en una copia que solo queda si termina bien) | *Fake* |
| `IEconomySource` | `FixedEconomySource` (la configuración y el catálogo reales, de `EconomyMother` y `ShopMother`) | *Stub* |
| `IPasswordHasher` | `FakePasswordHasher` (un *hash* legible y rápido; argon2id se prueba aparte) | *Fake* |
| `ITokenIssuer` | `FakeTokenIssuer` | *Stub* |
| `ITokenVerifier` | `StubTokenVerifier` | *Stub* |
| `IProgressSchemaChecker`, `ISpendSchemaChecker` | `FakeProgressSchemaChecker`, `FakeSpendSchemaChecker` | *Stub* |
| `IClock` | `FakeClock` | *Fake* |
| `IHealthProbe` | `FakeHealthProbe`, dentro de `HealthTestApi` (sana o caída) | *Stub* |
| `ILogger`, `IMetrics` | `RecordingLogger`, `RecordingMetrics` | *Spy* |

Las pruebas no los construyen: los esconde la Testing API de su área (§5.1).

**Cuándo un *mock* (`jest.fn()`):** solo para comprobar que algo **se llamó o no se llamó**, sin otro efecto visible. Por ejemplo: que con un resultado no plausible el repositorio no reciba ninguna escritura.

**Quién los escribe:** la IA, junto con las pruebas (D-59), y el equipo los revisa en el PR.

## 5. Convenciones

- **Nombre:** `should_[resultado]_when_[condición]`, en inglés. Ejemplo: `should_return_409_display_name_taken_when_name_exists_with_other_case`.
- **AAA:** bloques `// Arrange`, `// Act`, `// Assert`, en ese orden.
- **Un comportamiento por prueba**; el `describe` lleva el ID del ejemplo o de la regla (`describe('E-COM-2', …)`, `describe('SEC-API-03', …)`).
- **Cada prueba de integración y e2e empieza con la base vacía**: se trunca al inicio, y las pruebas no dependen del orden.
- **Sin esperas reales:** el tiempo sale de `FakeClock`; el *throttler* se prueba con un límite bajo configurado para el test.
- **Comportamiento, no detalles:** se comprueba la respuesta HTTP o lo guardado, no qué métodos internos se llamaron.


### 5.1 Arquitectura de pruebas (D-231)

Es la arquitectura de pruebas del curso, la misma que la app adoptó con D-176. Los tres niveles de la pirámide están migrados: las pruebas unitarias en T-19 (#84), las de integración en T-20 (#85) y las e2e en T-21 (#86). Las pruebas nuevas nacen con ella.

**Los tres niveles:**

| Nivel | Qué hace | Nombre | Ejemplo |
|---|---|---|---|
| 1. La prueba | Dice solo **qué** pasa. Es la especificación | `should_<resultado>_when_<condición>` | `should_store_the_consolidated_progress_when_the_device_sends_to_a_server_that_has_other_progress` |
| 2. Testing API | Expone `given…`, `when…` y `then…`. Esconde los dobles y la construcción de lo que se prueba. Si cambia un constructor, solo se toca este nivel | `<Área>TestApi` | `ProgressTestApi` |
| 3. Object Mother | Fabrica objetos de dominio válidos, en un solo lugar | `<Objeto>Mother` | `ProgressMother.consolidated()` |

**Cómo se escribe cada nivel:**

- **La prueba** llama solo a la Testing API y a los Mothers. No construye un caso de uso ni un adaptador, ni toca los dobles. Los bloques AAA de §5 se mantienen: `// Arrange` con los `given…`, `// Act` con un solo `when…` y `// Assert` con los `then…`. Si para preparar el escenario hace falta ejecutar el caso de uso antes (una sincronización anterior, una llamada que llena la caché), eso es un `given…` que la Testing API ejecuta antes del `when…`.
- **La Testing API** está en `test/support/api/<área>.test-api.ts`. Los `given…` devuelven `this`; los `when…` ejecutan una sola acción y son `async` si el caso de uso lo es; los `then…` tienen los `expect` y comprueban lo que se ve desde afuera (la respuesta, el error, lo guardado, lo registrado), no qué métodos se llamaron. Sus nombres hablan del dominio (`givenTheUserAlreadySynced`, `thenTheSyncChangedNothing`).
- **El Object Mother** está en `test/support/mothers/<objeto>.mother.ts`. Tiene métodos estáticos que devuelven objetos válidos, con valores por defecto, para que la prueba solo nombre el dato que le importa. Reemplaza las fábricas locales repetidas en cada archivo.

**La excepción:** los objetos de valor y las funciones puras se prueban directo o con su Mother, sin Testing API, porque la función ya es su propia API: `password-policy`, `ranking-policies`, `plausibility-policy`, `progress-consolidator`, `level-cursor`, `sort-level-rules`, `fit-level-rules`, `level-topologies`, `topology-geometry`, `default-boards`, el dominio de `wallet` (`rewardOf`, `Wallet`, `ShopCatalog`, `validateSpends`, `parseEconomyConfig`, `parseShopCatalog`), `Redactor`, `logLevelsFor`, la configuración (`loadConfig`) y las piezas de presentación que son funciones (`problem-details`, `exception-mapper`, `validation`, `access-log`). También `Argon2PasswordHasher`, que se construye sin colaboradores. Las pruebas de `test/unit/ops/` revisan archivos del repositorio, no código de `src/`.

**Dónde vive cada pieza:**

| Área | Testing API | Mothers |
|---|---|---|
| Cuentas | `AuthTestApi` (registro e inicio de sesión), `TokenTestApi` (`JwtTokenIssuer` y `JwtTokenVerifier`), `AuthGuardTestApi` (`JwtAuthGuard`) | `UserMother` |
| Progreso y ranking | `ProgressTestApi` (`GetProgress` y `SyncProgress`), `ProgressSchemaTestApi` (`AjvProgressSchemaChecker`), `LeaderboardTestApi` | `ProgressMother`, `BestAttemptMother` |
| Niveles | `LevelsTestApi` (`ListLevels` y `UpsertLevel`), `BundledLevelsTestApi` (`PublishBundledLevels`), `BundledLevelFilesTestApi` (`FileBundledLevelSource` y la copia de `prisma/seed/levels`), `LevelValidationTestApi` (`AjvLevelSchemaChecker` y `LevelValidator`) | `LevelMother` (sobre los ejemplos del contrato) |
| Cartera (miel y tienda, ECO-03) | `WalletTestApi` (`GetWallet` y `RecordSpends`), `SpendSchemaTestApi` (`AjvSpendSchemaChecker`) | `EconomyMother` (la configuración real de `prisma/seed/economy/` y el perfil de E-ECO-1), `ShopMother` (el catálogo real de `prisma/seed/shop/`), `SpendEntryMother`, `WalletMother` (los ejemplos del contrato) |
| Salud | `HealthTestApi` | — |
| Aspectos (D-42) | `AspectsTestApi` (`LoggingAspect` y `MetricsAspect`), `CacheTestApi` (`CacheAspect`), `LogAdaptersTestApi` (`NestLogger` y `LoggerMetrics`) | — |
| Integración, sobre PostgreSQL (T-20) | `UserStoreTestApi`, `ProgressStoreTestApi`, `ProgressTransactionsTestApi` (`PrismaTransactionRunner`), `LevelStoreTestApi` (`PrismaLevelRepository` y `PrismaLevelCatalog`), `SpendStoreTestApi` (`PrismaSpendHistory` y `PrismaSpendTransactionRunner`, con el bloqueo del usuario), `LevelSeedTestApi` (la publicación de los niveles incluidos y `SeedModule`), `RankingStoreTestApi` (`PrismaBestAttemptReader`), `HealthProbeTestApi`, `DataModelTestApi` (restricciones, *triggers* y la copia de datos de una migración, como la de los resultados sin poderes de ECO-04). Comparten `integration-database.ts`, que vacía la base al empezar cada prueba | Los mismos Mothers |
| e2e, sobre HTTP (T-21) | `AccountHttpTestApi` (registro, inicio de sesión, el *guard* y los roles), `ProgressHttpTestApi` (leer y sincronizar), `WalletHttpTestApi` (la cartera y los lotes de gastos), `LeaderboardHttpTestApi`, `LevelsHttpTestApi` (la descarga pública y el `POST`/`PUT` del administrador), `PlatformHttpTestApi` (salud, documentación, *throttling* y la tubería: validación, límite del cuerpo, errores y encabezados), `UseCaseLogHttpTestApi` y `AspectWiringTestApi` (D-42). Esconden `createTestApp`, `supertest`, los encabezados, el token y la base, y sus `then…` comprueban el estado, el cuerpo y que la respuesta cumpla el contrato (`test/support/contract.ts`) | Los mismos Mothers |

Los dobles de §4 siguen en `test/support/`.

**Lo que no cambia:** el nombre `should_<resultado>_when_<condición>`, los bloques AAA, un comportamiento por prueba, el ID en el `describe` (§6) y los *fakes* escritos a mano (D-56). No se agregan librerías.

**Cómo lo hace cumplir el CI:** una regla de ESLint por nivel (`no-restricted-syntax`, `eslint.config.js`). En `test/unit/**/*.spec.ts` prohíbe construir un caso de uso (`new …UseCase(`); en `test/integration/**/*.spec.ts`, un adaptador Prisma (`new Prisma…(`), y en `test/e2e/**/*.spec.ts` (`no-restricted-imports`), importar `supertest` o `createTestApp`. El resto lo revisa la persona que revisa el PR: que la prueba no toque los dobles, que use los Mothers y que un adaptador con colaboradores pase por su Testing API.

**Prueba de referencia:** `test/unit/modules/progress/sync-progress.use-case.spec.ts`. Así se ve una prueba con los tres niveles:

```ts
describe('E-COM-2 · consolidating what was sent with what is stored (RN-COM-83, 84)', () => {
  it('should_store_the_consolidated_progress_when_the_device_sends_to_a_server_that_has_other_progress', async () => {
    // Arrange
    const progress = new ProgressTestApi().givenTheStoredProgressOf('user-1', ProgressMother.server());

    // Act
    await progress.whenTheUserSyncs('user-1', ProgressMother.device());

    // Assert
    progress.thenTheStoredProgressIs('user-1', ProgressMother.consolidated());
  });
});
```

## 6. Trazabilidad

Cada ejemplo de los documentos compartidos (E-COM-2, E-COM-3, E-HF-NIVEL, E-ECO-1 a 5, E-TND-1 a 3; RNF-22) y cada control `SEC-*` con prueba tiene su `describe` con el ID. Un script de CI lista los IDs de `docs/requirements/` y `docs/security/` y falla si alguno no aparece en `test/`.

## 7. Cobertura (D-58)

| Parte | Mínimo |
|---|---|
| `src/**/domain/**` | **90 %** de líneas |
| `src/**/application/**` | **80 %** |
| Total | **70 %** |

Se configura en `jest.config.ts` con `coverageThreshold`, que acepta un umbral por patrón de rutas; Jest **hace fallar el CI** si alguno queda debajo. `main.ts`, los módulos de NestJS y `src/prisma/` no cuentan.

## 8. Pruebas del código generado por IA (D-59)

1. La IA escribe el código **y sus pruebas** en el mismo PR, siguiendo §5.
2. Un integrante **lee y ajusta** las pruebas antes de aprobar: que prueben la regla o el control de seguridad, y no la implementación; que cubran su ejemplo o su `SEC-*`.
3. La plantilla de PR tiene una casilla para esto, y `AI_USAGE.md` dice qué ajustó cada integrante.
4. Si la revisión no alcanza, se cambia a la opción B de D-59: el integrante escribe primero las pruebas.

## 9. CI en cada PR

`.github/workflows/ci.yml`. PostgreSQL corre como *service container* con los datos en memoria (D-57):

```yaml
services:
  postgres:
    image: postgres:16
    env:
      POSTGRES_PASSWORD: test
      POSTGRES_DB: hexablock_test
    ports: ["5432:5432"]
    options: >-
      --tmpfs /var/lib/postgresql/data
      --health-cmd "pg_isready -U postgres"
      --health-interval 5s --health-retries 10
```

Pasos, en orden:
1. `npm ci`
2. `npm run lint` y `npm run format:check`
3. Contrato: `python3 docs/contracts/check_contracts.py` y un linter de OpenAPI (Redocly o Spectral); `prisma/seed/levels/` igual a `hexablock-app/app/assets/levels/` (D-61), que comprueba `check_shared.py` en docs-check; las pruebas unitarias validan además esos 28 niveles con las reglas de LVL-02, así que una copia que la API rechazaría falla antes de desplegar
4. `npx prisma migrate deploy` sobre la base de prueba
5. `npm test -- --coverage` (unitarias, integración y e2e, con los umbrales de §7)
6. Script de trazabilidad (§6)

Costo: el repo es público, así que los *runners* estándar no gastan minutos. El contenedor suma unos segundos de arranque (D-57).

## 10. Fuera del alcance (por ahora)

| Qué | Por qué |
|---|---|
| Prueba de carga para RNF-33 (p95 ≤ 500 ms) | Se corre a mano contra el entorno de EC2 antes de la entrega, con una herramienta simple (por ejemplo `autocannon`) |
| Pruebas de mutación (Stryker) | *Could*, si sobra tiempo |
