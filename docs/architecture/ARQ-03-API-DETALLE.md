# ARQ-03 — Arquitectura detallada del backend (Paso 4)

| Campo | Valor |
|---|---|
| Estado | **Decidido (19-11-2026)**: D-38, D-39, D-42 y D-43 (`docs/DECISIONES.md`) |
| Fecha | 2026-11-19 |
| Repositorio | `hexablock-api` (`docs/architecture/ARQ-03-API-DETALLE.md`) |
| Parte de | `ARQ-01-API-GENERAL.md` (módulos, estructura, recorrido de una petición) y D-22 |
| Fija | Forma de los casos de uso, errores, casos de uso y puertos por módulo, aspectos AOP, mecanismos HTTP de NestJS, patrones y ejemplos de SOLID |
| No fija | Rutas, DTOs y datos: `docs/contracts/` y `ARQ-04-API-DATOS.md` (Paso 5) |
| Diagramas | `docs/diagrams/clases.puml` y `clases-dominio.puml` (PlantUML, D-76) y `capas.mmd` (Mermaid) |

> Las rutas definitivas están en `docs/contracts/openapi.yaml` (Paso 5, D-23); si esta página y el contrato difieren, manda el contrato. Todas llevan el prefijo **`/v1`** salvo `/health`, que usan el *healthcheck* de Docker y el monitoreo (D-46). El código va en inglés.

---

## 1. Forma de los casos de uso (D-38)

La misma idea que en la app: **una interfaz**, un método, y la entrada como un solo objeto.

```ts
// src/common/application/use-case.ts
export interface UseCase<I, O> {
  execute(input: I): Promise<O>;
}
```

Cada caso de uso es **una clase** en `application/` de su módulo (D-22). El controlador solo traduce HTTP → entrada y salida → DTO. El `userId` **siempre** viene del JWT, nunca del cuerpo ni de la URL (SEC-API-01).

## 2. Errores (D-39)

- **Por dentro, excepciones tipadas.** El dominio y los casos de uso lanzan errores de la aplicación (`DomainError` y sus subclases); los adaptadores traducen los de Prisma, argon2 o JWT a esos mismos tipos.
- **Hacia afuera, una respuesta uniforme y estándar.** En el backend, el borde no es una pantalla sino la respuesta HTTP. El **filtro global de errores** de NestJS cumple el papel del `Result` de la app: convierte cada error en **Problem Details (RFC 9457)** con su código HTTP y nunca muestra un *stack* (RF-91, SEC-API-08, D-51). El filtro atrapa **todo**, también los errores que genera el propio NestJS (JSON mal formado, cuerpo demasiado grande, ruta inexistente), para que ningún mensaje del *framework* llegue al cliente (CWE-211).

**Forma de la respuesta** (`Content-Type: application/problem+json`):

```json
{
  "type": "https://hexablock-api.example/problems/display-name-taken",
  "title": "Display name already taken",
  "status": 409,
  "detail": "Choose a different display name.",
  "instance": "urn:uuid:7f1c0e2a-4b9d-4c35-9e7a-2d1f0b6c8a11",
  "code": "display-name-taken"
}
```

| Campo | Regla |
|---|---|
| `type` | URI absoluta y **fija por tipo**: `<PROBLEM_BASE_URI><code>`. `PROBLEM_BASE_URI` es una variable de entorno con el dominio público de la API más `/problems/` (en los documentos, `https://hexablock-api.example/problems/`, un dominio reservado para ejemplos). Nunca apunta a un host interno ni lleva datos de la petición. La app no la abre: el RFC 9457 §3.1.1 dice que el cliente no debe abrirla automáticamente |
| `title` | Fijo por tipo, en inglés |
| `status` | El mismo código HTTP de la respuesta |
| `detail` | Fijo por tipo, en inglés, para quien desarrolla. **Nunca** lleva valores enviados, nombres de tablas, rutas ni mensajes de librerías (CWE-209) |
| `instance` | `urn:uuid:<correlation id>`: el mismo id que queda en el registro, para buscar el error sin mostrar detalles (ASVS 7.4.1) |
| `code` | Campo propio: el identificador estable que lee la app, en `kebab-case`, igual al final de `type` |
| `errors` | Campo propio, solo en los 400: `[{ "pointer": "/displayName", "code": "too-short" }]`. `pointer` es un JSON Pointer (RFC 6901) al campo; **no** se repite el valor enviado |

| Error | Lo lanza | HTTP | `code` | Además |
|---|---|---|---|---|
| `ValidationError` | `ValidationPipe`, JSON mal formado | 400 | `validation-failed` | `errors` por campo |
| `InvalidLevelError` | Validador de niveles (RN-COM-71, RN-HF-12, RN-HF-14, RN-HS-12, RN-HS-13) | 400 | `invalid-level` | `errors` con la regla que falló (ej. `rn-hf-12-d`) |
| `ImplausibleResultError` | Política de plausibilidad (RN-COM-108) | 400 | `implausible-result` | — |
| `InvalidCredentialsError` | `LoginUseCase`: correo inexistente o contraseña errónea, **la misma respuesta** y en tiempo constante | 401 | `invalid-credentials` | `WWW-Authenticate: Bearer` |
| `UnauthorizedError` | Guard de JWT: sin token, token vencido o alterado; `PrismaTransactionRunner`, cuando el usuario de un token vigente ya no existe (clave foránea `23503` al sincronizar) | 401 | `unauthorized` | `WWW-Authenticate: Bearer` y, si llegó un token, `error="invalid_token"` sin descripción (RFC 6750 §3) |
| `ForbiddenError` | Guard de roles | 403 | `forbidden` | — |
| `NotFoundError` | Repositorios; ruta inexistente | 404 | `not-found` | — |
| `ConflictError` | `RegisterUserUseCase` | 409 | `email-taken` (D-03) o `display-name-taken` (RN-COM-109) | — |
| `ConflictError` | `UpsertLevelUseCase` | 409 | `level-exists` (`POST` con un `id` que ya existe) o `stale-version` (`PUT` sin subir la `version`) | — |
| Cuerpo demasiado grande | Límite de 100 KB (SEC-API-04) | 413 | `payload-too-large` | — |
| Límite de peticiones | Throttler | 429 | `too-many-requests` | `Retry-After` en segundos (RFC 6585) |
| Cualquier otro | — (error de programación) | 500 | `internal-error` | Se registra completo con el *correlation id* |
| Base de datos caída | `CheckHealthUseCase` | 503 | `service-unavailable` | Solo en `/health` |

## 3. Casos de uso y puertos por módulo

| Módulo | Caso de uso | Entrada → salida | Puertos que usa | Ruta orientativa |
|---|---|---|---|---|
| `auth` | `RegisterUserUseCase` | `RegisterInput` → `AuthResult` (JWT) | `IUserRepository`, `IPasswordHasher`, `ITokenIssuer` | `POST /v1/auth/register` |
| `auth` | `LoginUseCase` | `Credentials` → `AuthResult` | `IUserRepository`, `IPasswordHasher`, `ITokenIssuer` | `POST /v1/auth/login` |
| `progress` | `GetProgressUseCase` | `{ userId }` → progreso de las 4 variantes | `IProgressRepository` | `GET /v1/me/progress` |
| `progress` | `SyncProgressUseCase` | `{ userId, gameId, body }` → valor consolidado de lo enviado (D-27); el cuerpo se valida en el caso de uso con `progressUpdate` y la forma de la variante. El resultado sin poderes (`ranked`) se consolida aparte y se guarda en las columnas `ranked_*` de cada mejor intento; un nivel con resultado sin poderes que no está completado en su sección es `400 validation-failed` (RN-COM-116, ECO-04) | `IProgressSchemaChecker`, `ILevelCatalog` (de `levels`), `ITransactionRunner` (su unidad de trabajo bloquea la fila y guarda el progreso y los mejores intentos), `IClock` | `PUT /v1/me/progress/{gameId}` |
| `leaderboard` | `GetLeaderboardPageUseCase` | `LeaderboardQuery` → página, igual para todos (la que se guarda en caché); solo con los resultados sin poderes (RN-COM-100, 116) | `IBestAttemptReader` | — |
| `leaderboard` | `GetLeaderboardUseCase` | `LeaderboardQuery` (+ `userId?`) → página + posición propia; 400 si se pide un nivel en Lines o Merge, 404 si el nivel no está publicado para esa variante y figura | `IBestAttemptReader`, `ILevelCatalog` (de `levels`), la página en caché | `GET /v1/leaderboard/{gameId}` |
| `levels` | `ListLevelsUseCase` | `{ gameId, topology, cursor?, limit }` → página de niveles cambiados + `nextCursor` (D-48) | `ILevelRepository`, `ILevelCursorCodec` | `GET /v1/levels` |
| `levels` | `UpsertLevelUseCase` (admin) | `LevelDefinition` → nivel guardado | `ILevelRepository`, `LevelValidator` | `POST /v1/levels`, `PUT /v1/levels/{id}` |
| `levels` | `PublishBundledLevelsUseCase` | — → cuántos niveles creó, actualizó o dejó igual (D-61) | `IBundledLevelSource`, `ILevelRepository`, `LevelValidator` | — (lo invoca `SeedConsoleAdapter` desde `src/seed.ts` al arrancar el contenedor) |
| `health` | `CheckHealthUseCase` | — → estado | `IHealthProbe` | `GET /health` |
| `wallet` | `LoadEconomyUseCase` | — → `IEconomySource` validado al arranque (RN-TND-04) | `IEconomyFileReader` | — (arranque de `WalletModule`) |
| `wallet` | `GetWalletUseCase` | `{ userId }` → miel ganada (`rewardOf` sobre el progreso consolidado), gastada, saldo, inventario e historial (RN-ECO-21, 31, 34) | `ISpendHistory` (lectura), `IProgressRepository` (que `progress` exporta, solo lectura), `ILevelCatalog` (de `levels`: `findDetailsByIds` da el `order` y la sección `variant` de cada nivel jugado, D-274), `IEconomySource` (copias de `economy.json` y `catalog.json` en `prisma/seed/`, leídas una vez al arrancar). Los tres últimos los usa `WalletCalculator`, que comparten los dos casos de uso | `GET /v1/me/wallet` |
| `wallet` | `RecordSpendsUseCase` | `{ userId, body }` → resultado por entrada (aceptada o rechazada con su motivo) + la cartera (RN-ECO-30 a 33); el cuerpo se valida en el caso de uso con `spendBatch` (400 si no lo cumple, también con más de 100 entradas); valida cada entrada con `validateSpends` y guarda solo las nuevas, en una unidad de trabajo que bloquea la fila del usuario para que dos lotes a la vez no compren dos veces el mismo cosmético | `ISpendSchemaChecker`, `IEconomySource`, `ISpendTransactionRunner` (su unidad de trabajo bloquea al usuario, lee el historial y agrega las entradas), `WalletCalculator` | `POST /v1/me/wallet/spends` |

**Dominio de cada módulo** (sin NestJS ni Prisma, D-22):

| Módulo | Clases de dominio |
|---|---|
| `users` | `User`, `Role` (el rol nunca se acepta del cliente, SEC-API-03) |
| `progress` | `VariantProgress`, `BestAttempt`, `ProgressConsolidator` (RN-COM-83, 84: la misma regla y los mismos ejemplos que la app, ARQ-S-03; consolida aparte el resultado sin poderes, RN-COM-116), `RankedResults` (el resultado sin poderes de una sección: su `ranked` o, si no lo trae, sus propios resultados; la forma que se guarda sin `ranked` cuando es igual; los niveles sin poderes que no están completados), `PlausibilityPolicy` (RN-COM-108) e `IProgressVariantStrategy` con tres estrategias reutilizables: `HighScoreVariantStrategy` (Lines, Merge), `FitVariantStrategy` y `SortVariantStrategy`. Cada una da el orden de dos resultados (`sortKey`), lo que es plausible (`isPlausible`), las métricas de rendimiento (`metricsOf`) y si acepta la topología `any` (`acceptsAnyTopology`, RN-COM-75, D-260). `ProgressVariantRegistry` las guarda por `gameId` con `satisfies Record<GameId, …>` (D-261); el consolidador, la política y `SyncProgressUseCase` le piden la de la variante y no preguntan por el `gameId` |
| `leaderboard` | `IRankingPolicy` con `EndlessRanking` (Lines, Merge), `FitLevelRanking` (P-07), `SortLevelRanking` (D-04), `LevelsGlobalRanking` (RN-COM-104) y `RANKING_TIE_BREAKERS` (fuente única de desempates por fecha y `userId`, RN-COM-105). `IRankingVariantStrategy` reúne lo que cambia entre variantes: la política global (`global`), la de un nivel (`level`, solo en Fit y Sort) y si acepta la topología `any` (`acceptsAnyTopology`, RN-COM-75, D-260). `RankingPolicyRegistry` las guarda por `gameId` con `satisfies Record<GameId, …>` (D-261); `policyFor(gameId, levelId)` da la política de la petición o lanza `LevelRankingNotAllowedError` si se pide un nivel a una variante sin ranking por nivel (la capa 2 lo traduce a 400 `not-allowed` en `/levelId`). Los casos de uso no preguntan por el `gameId` |
| `levels` | `LevelDefinition`, `LevelCursor` (`START`), e `ILevelVariantStrategy` con `FitLevelVariantStrategy` y `SortLevelVariantStrategy`. Cada una da las reglas estructurales de la variante (`checkStructure`: RN-HF-12 o RN-HS-12, con los modificadores que declara el nivel, RN-HF-14 y RN-HS-13, D-270; delegan en `checkFitStructure` y `checkSortStructure` del dominio emitiendo `DomainIssue` sin JSON Pointers) y si acepta la topología `any` (`acceptsAnyTopology`, RN-COM-75, D-260). `LevelVariantRegistry` las guarda por `gameId` con `satisfies Record<LevelGameId, …>` (D-261); `LevelGameId` sale de `LEVEL_GAME_IDS`. `LevelValidator` (capa 2, `application/`, D-19) coordina esquema común, `id` y estrategia, y convierte `DomainIssue` a `FieldError` |
| `wallet` | `EconomyConfig` (`LevelReward`, `RecordReward`, logros), `rewardOf` (RN-ECO-10 a 14, D-274), `ShopCatalog`, `ShopItem` y `validateShopCatalog` (invariantes puras de RN-TND-01 a 04), `Wallet` y `SpendEntry` (RN-ECO-20, 21, 32), `validateSpends` (RN-ECO-33, RN-TND-03, 04, 12; motivos en `kebab-case`). Es un port de la capa 2 de la app (`hexa_application`): la misma configuración y los mismos ejemplos (E-ECO-1 a 5, E-TND-1 a 3) |

**Adaptadores** (`infrastructure/` y `presentation/`, capa 3): `PrismaUserRepository`, `PrismaProgressRepository`, `PrismaTransactionRunner` (con `ProgressUnitOfWork`), `PrismaBestAttemptReader`, `PrismaLevelRepository`, `PrismaLevelCatalog`, `Base64LevelCursorCodec`, `FileBundledLevelSource`, `SeedConsoleAdapter` (`levels/presentation/`), `PrismaSpendHistory`, `PrismaSpendTransactionRunner`, `FileEconomySource` (`mapEconomyConfig` y `mapShopItems` para JSON) y `AjvSpendSchemaChecker` (`wallet`, ECO-03), `AjvProgressSchemaChecker`, `AjvLevelSchemaChecker`, `SystemClock`, `Argon2PasswordHasher`, `JwtTokenIssuer`, `PrismaHealthProbe`. **Capa 4**: `main.ts`, `seed.ts` (ciclo de vida), `PrismaService`, los `*.module.ts` y la configuración (D-22).

**Excepciones permitidas por D-22 y distinción ejecución vs código.** La capa de presentación (`src/common/presentation/`, guards y `SeedConsoleAdapter`) puede importar los errores tipados de `src/common/domain/domain-error.ts` (`DomainError`, `UnauthorizedError`, `ForbiddenError`, `TooManyRequestsError`, `InvalidLevelError`, `FieldError`) porque constituyen el lenguaje común de errores entre capas; en los módulos de negocio, las opciones de validación y DTOs de salida se exponen desde `application/`. En el diagrama `docs/diagrams/capas.mmd`, las flechas dobles (`==>`) indican llamadas en tiempo de ejecución (controlador → aspecto → caso de uso) y las flechas simples/punteadas (`-->`, `-.->`) indican dependencias de código e inversión de dependencias (DIP).

## 4. Aspectos AOP (D-42)

Clases decoradoras sobre `UseCase<I, O>`, en `src/common/application/aspects/` (capa 2). Solo dependen de puertos de `src/common/application/`: `ILogger`, `IMetrics` e `IClock`. Sus adaptadores están en `src/common/infrastructure/` (`NestLogger`, `LoggerMetrics`, `SystemClock`).

| Aspecto | Patrón | Qué hace | A qué casos de uso |
|---|---|---|---|
| `LoggingAspect<I, O>` | Decorator | Registra `<caso> started` (debug) con la entrada **redactada** por `Redactor`, `<caso> finished` (info) con los milisegundos y `<caso> failed` (warn) con los milisegundos y el **nombre** del error, nunca su mensaje. Vuelve a lanzar el error. `RegisterUser` y `Login` no registran su entrada, ni redactada: SEC-WEB-06 prohíbe registrar el cuerpo de `/v1/auth/*` | Todos |
| `MetricsAspect<I, O>` | Decorator | Mide la duración, también de una ejecución que falla, y avisa con `IMetrics.reportOverBudget` si supera el presupuesto de `METRICS_BUDGET_MS` (500 ms por defecto, D-247) | `SyncProgress`, `GetLeaderboard` y `RecordSpends` (los más costosos) |
| `CacheAspect<I, O>` | Proxy de caché | Guarda la respuesta unos segundos por clave de entrada, con un tope de entradas | `GetLeaderboardPage` (30 s); la posición propia la calcula aparte `GetLeaderboard` |

`Redactor` usa las mismas reglas que el de la app: oculta el valor de una clave que nombra un secreto (`pass`, `token`, `secret`, `auth`, `mail`…, comparando una parte de la clave en minúsculas) y, dentro de cualquier texto, los correos, los JWT, el token después de `Bearer` y el valor después de `password=` o `token:`. El nombre visible no es un secreto (D-163).

**Que el registro no cueste ni rompa nada (SEC-API-04).** La entrada solo se redacta si la línea `debug` se va a escribir (`ILogger.isDebugEnabled()`), así que en producción ni se lee. Cuando se redacta, el tiempo es lineal: un texto de más de 512 caracteres se oculta entero sin leerlo y los patrones tienen repeticiones acotadas, así que un cuerpo de 100 kB no bloquea la API. Si escribir una línea falla, `LoggingAspect` lo ignora: la respuesta o el error del caso de uso no cambian, y `NestLogger` escribe `{"unprintable":true}` en lugar de datos que JSON no puede imprimir.

```ts
// src/common/application/aspects/logging.aspect.ts
export class LoggingAspect<I, O> implements UseCase<I, O> {
  private static readonly redactor = new Redactor();

  constructor(
    private readonly inner: UseCase<I, O>,
    private readonly logger: ILogger,
    private readonly clock: IClock,
    private readonly name: string,
    private readonly options: LoggingOptions = {}, // { logInput: false } in RegisterUser and Login
  ) {}

  async execute(input: I): Promise<O> {
    this.logger.debug(`${this.name} started`,
      this.options.logInput === false ? undefined : { input: LoggingAspect.redactor.redact(input) });
    const started = this.clock.now().getTime();
    try {
      const output = await this.inner.execute(input);
      this.logger.info(`${this.name} finished`, { ms: this.clock.now().getTime() - started });
      return output;
    } catch (error) {
      this.logger.warn(`${this.name} failed`, {
        ms: this.clock.now().getTime() - started,
        error: error instanceof Error ? error.name : typeof error,
      });
      throw error; // the global exception filter turns it into the HTTP response
    }
  }
}
```

**Ensamblado.** `AspectsModule` (global, capa 4, `src/common/config/`) une los puertos a sus adaptadores y ofrece `UseCaseAspects`, que arma las cadenas siempre en el mismo orden: `logged(nombre, caso)` y `measured(nombre, caso)`, que es `MetricsAspect` sobre `LoggingAspect`. Cada `*.module.ts` registra el caso de uso **ya envuelto** con un `useFactory`, así que el controlador recibe `UseCase<I, O>` y no sabe que hay aspectos:

```ts
// src/modules/leaderboard/leaderboard.module.ts
{ provide: RANKING_POLICIES, useFactory: () => RankingPolicyRegistry.ofTheSuite() },
{
  provide: GET_LEADERBOARD_PAGE,
  inject: [BEST_ATTEMPT_READER, RANKING_POLICIES, CLOCK, USE_CASE_ASPECTS],
  useFactory: (reader, rankings, clock, aspects: UseCaseAspects) =>
    new CacheAspect(aspects.logged('GetLeaderboardPage', new GetLeaderboardPageUseCase(reader, rankings)),
      clock, { ttlSeconds: 30, maxEntries: 1000 }),
},
{
  provide: GET_LEADERBOARD,
  inject: [GET_LEADERBOARD_PAGE, BEST_ATTEMPT_READER, LEVEL_CATALOG, RANKING_POLICIES, USE_CASE_ASPECTS],
  useFactory: (page, reader, catalog, rankings, aspects: UseCaseAspects) =>
    aspects.measured('GetLeaderboard', new GetLeaderboardUseCase(page, reader, catalog, rankings)),
}
```

El orden es el mismo que en la app: Cache → Metrics → Logging → caso de uso. Lo de afuera decide si hace falta ejecutar (caché), después se mide y lo más cercano al caso de uso registra. Una página que sale de la caché no se mide ni se registra.

**El *correlation id* (D-248).** `correlationIdMiddleware` lo pone en la petición; `RequestContextInterceptor` lo guarda en un `AsyncLocalStorage` de Node alrededor del controlador, y `NestLogger` lo agrega al final de cada línea (`instance=<id>`, como el registro de accesos y el `instance` de un error). Los casos de uso y la capa 2 no lo ven. Fuera de una petición, como en el *seed*, la línea termina en `instance=-`. En producción el registro no muestra el nivel `debug` (`logLevelsFor` en `app.setup.ts`), así que tampoco las entradas redactadas.

**Pruebas.** `AspectsTestApi` (unitarias: lo que registra, mide y responde cada aspecto), `LogAdaptersTestApi` (los adaptadores), `AspectWiringTestApi` (e2e sin base: cada caso de uso del `AppModule` se registra, y solo `SyncProgress`, `GetLeaderboard` y `RecordSpends` se miden) y `UseCaseLogHttpTestApi` (e2e con PostgreSQL: el *correlation id* de la línea es el `instance` de la respuesta de error y el cuerpo de `/v1/auth/*` no aparece).

**Lo propio de HTTP queda en NestJS** (no es AOP sobre casos de uso, sino tubería web):

| Necesidad | Mecanismo de NestJS | Control |
|---|---|---|
| Autenticación y roles, con denegación por defecto. Una ruta `@Public()` no pide token; una `@PublicWithOptionalUser()` (el ranking) tampoco, pero si llega un token válido lee al usuario, y uno vencido o alterado la deja anónima en lugar de responder 401, porque el contrato declara `security: [{}, bearerAuth]` sin 401. Solo se ignora el `UnauthorizedError` del verificador | Guards | SEC-API-02, 05 |
| Validación de entrada con *whitelist* | `ValidationPipe` global | SEC-API-03 |
| Límite de peticiones | `@nestjs/throttler` | SEC-API-04 |
| Respuesta de error uniforme | Filtro global de excepciones | RF-91, SEC-API-08 |
| Registro de accesos HTTP (método, ruta, estado, duración, *correlation id*; 401, 403, 429 y 5xx) | Interceptor de acceso | SEC-WEB-06 |

## 5. Patrones del backend (para el README)

| Patrón | Categoría | Dónde (ruta prevista) |
|---|---|---|
| Registry | Creacional | `ProgressVariantRegistry.for(gameId)`: la estrategia del progreso de cada variante, armada una vez en `ProgressModule` con los topes de puntaje de `AppConfig` (`SCORE_CAP_*`, RN-COM-108); `RankingPolicyRegistry.policyFor(gameId, levelId)`: la política del ranking de cada variante, armada una vez en `LeaderboardModule`; `LevelVariantRegistry.for(gameId)`: las reglas de los niveles de cada variante, armada en `LevelsModule` y en `LevelsSeedModule` (D-261) |
| Singleton (por inyección) | Creacional | Proveedores de NestJS (alcance por defecto) |
| Decorator | Estructural | `LoggingAspect`, `MetricsAspect` |
| Proxy | Estructural | `CacheAspect` |
| Adapter | Estructural | Repositorios Prisma, `Argon2PasswordHasher`, `JwtTokenIssuer` |
| Strategy | Comportamiento | `IRankingPolicy`, `IRankingVariantStrategy`, `IProgressVariantStrategy`, `ILevelVariantStrategy` (la validación de la sección de cada `gameId`) |
| Template Method | Comportamiento | `LevelValidator.validate()`: pasos fijos (esquema común, luego el id) y un paso por variante, que da la `ILevelVariantStrategy` de su `gameId` |
| Chain of Responsibility | Comportamiento | La tubería de NestJS: throttler → guard → pipe → controlador (la provee el framework) |

## 6. SOLID, con un ejemplo cada uno

| Principio | Ejemplo | Por qué lo cumple |
|---|---|---|
| **S** | `SyncProgressUseCase` solo orquesta; `ProgressConsolidator` consolida; `PrismaProgressRepository` guarda | Cambiar la regla de consolidación no toca la persistencia |
| **O** | Una variante nueva agrega su `IRankingVariantStrategy` (con sus `IRankingPolicy`), su `IProgressVariantStrategy` y, si tiene niveles, su `ILevelVariantStrategy`, y se registra por `gameId`; el compilador exige registrarla (D-261) | `GetLeaderboardUseCase`, `GetLeaderboardPageUseCase`, `SyncProgressUseCase`, `ProgressConsolidator`, `PlausibilityPolicy`, `LevelValidator` y `ListLevelsUseCase` no cambian |
| **L** | `GetLeaderboardUseCase` ordena con cualquier `IRankingPolicy` | No pregunta por la variante |
| **I** | `IBestAttemptReader` (lectura, `leaderboard`) separado de `ITransactionRunner` / `ProgressUnitOfWork` (escritura transaccional, `progress`) | `leaderboard` no puede escribir intentos |
| **D** | Los casos de uso dependen de `IPasswordHasher` y de `IUserRepository`; `Argon2PasswordHasher` y `PrismaUserRepository` los implementan en `infrastructure/` | ESLint impide que `domain/` y `application/` importen Prisma (ARQ-01-API §8) |

## 7. Diagramas (D-43)

| Diagrama | Fuente editable | Imagen para el README | Cómo se genera |
|---|---|---|---|
| Clases, general (capas 1 a 4 y cómo se comunican) | `docs/diagrams/clases.puml` | `docs/diagrams/clases.png` | DanielHaro28, con la extensión de PlantUML de VS Code |
| Clases, dominio y casos de uso | `docs/diagrams/clases-dominio.puml` | `docs/diagrams/clases-dominio.png` | Igual |
| Capas Clean | `docs/diagrams/capas.mmd` | `docs/diagrams/capas.png` | Generada con Mermaid al escribirlo |

El diagrama de extensibilidad es del juego: vive en `hexablock-app`.
