# Honeycomb Buzzle · NestJS API

[![CI](https://github.com/DanielHaro28/hexablock-api/actions/workflows/ci.yml/badge.svg)](https://github.com/DanielHaro28/hexablock-api/actions/workflows/ci.yml)
[![Deploy](https://github.com/DanielHaro28/hexablock-api/actions/workflows/deploy.yml/badge.svg)](https://github.com/DanielHaro28/hexablock-api/actions/workflows/deploy.yml)
[![Health](https://github.com/DanielHaro28/hexablock-api/actions/workflows/health-check.yml/badge.svg)](https://github.com/DanielHaro28/hexablock-api/actions/workflows/health-check.yml)
![Node.js](https://img.shields.io/badge/Node.js-26.13.1-339933?logo=nodedotjs)
![NestJS](https://img.shields.io/badge/NestJS-12.6.3-E0234E?logo=nestjs)
![Prisma](https://img.shields.io/badge/Prisma-7.10.1-2D3748?logo=prisma)
[![Tests](https://img.shields.io/badge/tests-unit%20%C2%B7%20integration%20%C2%B7%20e2e-116267)](#running-tests)
[![License](https://img.shields.io/badge/license-MIT-58419A)](LICENSE)

NestJS REST API for [Honeycomb Buzzle](https://github.com/DanielHaro28/hexablock-app) (formerly HexaBlock Suite) covering accounts, progress consolidation, leaderboards, published levels and the honey wallet. The repositories and packages keep the `hexablock` name. Deployed with Docker, PostgreSQL and Caddy on AWS EC2 at [`https://hexablock.duckdns.org`](https://hexablock.duckdns.org/docs).

[API overview](#api-overview) · [Getting started](#getting-started) · [Architecture](#architecture) · [Class search](#class-search) · [Design patterns](#design-patterns) · [SOLID principles](#solid-principles) · [AOP](#aop) · [Tests](#running-tests)

## Description

The server never executes game rules. Instead, it enforces plausibility bounds, runs deterministic progress consolidation that matches the Flutter app (verified against shared consolidation test cases), and validates level definitions structurally before publishing them. Every endpoint and error payload is governed by the single-source OpenAPI 3.1 contract ([`docs/contracts/openapi.yaml`](docs/contracts/openapi.yaml)) and Problem Details (RFC 9457).

## API overview

| Method | Path | Auth | Summary |
|---|---|---|---|
| `GET` | `/health` | Public | API and PostgreSQL availability (used by Docker and hourly monitoring) |
| `POST` | `/v1/auth/register` | Public (5 req/min/IP) | Create an account and start a 24 h JWT session |
| `POST` | `/v1/auth/login` | Public (5 req/min/IP) | Authenticate with constant-time 401 for unknown email or wrong password |
| `GET` | `/v1/me/progress` | Bearer JWT | Progress across all four variants and topologies for the authenticated user |
| `PUT` | `/v1/me/progress/{gameId}` | Bearer JWT | Consolidate device results with server state and update ranked best attempts |
| `GET` | `/v1/me/wallet` | Bearer JWT | Calculated honey earned, spends, balance, inventory and spend history |
| `POST` | `/v1/me/wallet/spends` | Bearer JWT | Idempotently record a batch of up to 100 spend entries and return the wallet |
| `GET` | `/v1/leaderboard/{gameId}` | Optional JWT | Paginated ranking by variant, topology and optional level, plus caller rank |
| `GET` | `/v1/levels` | Public | Incremental cursor-paginated feed of published levels (`limit` up to 100) |
| `POST` | `/v1/levels` | Admin JWT (`ADMIN`) | Publish a new level after schema and variant structural validation |
| `PUT` | `/v1/levels/{id}` | Admin JWT (`ADMIN`) | Update a published level (requires a strictly higher `version`; levels are never deleted) |

The read-only admin panel is served at [`/admin`](src/modules/admin/presentation/admin-panel.controller.ts). Its static page is public. The [`/v1/admin` endpoints](src/modules/admin/presentation/admin.controller.ts) require an `ADMIN` JWT to read the overview, logs, users, user progress, spends, levels and leaderboard.

Interactive Swagger UI is served at `/docs` directly from [`docs/contracts/openapi.yaml`](docs/contracts/openapi.yaml). A global JWT guard denies access by default—the admin panel assets, health, auth and level-feed routes are `@Public()`, while the leaderboard uses `@PublicWithOptionalUser()`. Passwords (15–128 characters, checked against a common-password list) are hashed with `argon2id`, and every error returns `application/problem+json` with a stable `code` and a correlation-id `instance`.

## Tech stack

See [Versions](#versions) below for the exact pinned releases.

| Responsibility | Technology |
|---|---|
| Runtime and framework | Node.js, TypeScript, NestJS |
| Persistence | PostgreSQL, Prisma ORM (`@prisma/adapter-pg`) |
| Security and validation | `argon2`, `@nestjs/jwt`, `helmet`, `@nestjs/throttler`, `class-validator`, Ajv |
| API contract | OpenAPI 3.1 + JSON Schema (`docs/contracts/`) served via `@nestjs/swagger` |
| Deployment | Multi-stage Docker image, Caddy reverse proxy (HTTPS) on AWS EC2 |

## Getting started

### Versions

Exact versions used by the team, CI and production. Upgrading any of them requires a pull request updating this table and the pinned files.

| Tool | Version | Notes |
|---|---|---|
| Node.js | 26 LTS (`26.13.1`) | Active LTS until 27-10-2027; pinned in [`.nvmrc`](.nvmrc), `engines` in [`package.json`](package.json), [`Dockerfile`](Dockerfile) and CI |
| TypeScript | `6.0.3` | Pinned in [`package.json`](package.json) |
| NestJS | `12.6.3` | `@nestjs/*` core packages pinned in `package-lock.json` |
| Prisma ORM | `7.10.1` | `prisma`, `@prisma/client` and `@prisma/adapter-pg` (Prisma 7) |
| PostgreSQL | `18.7` | `postgres:18.7-alpine` in [`docker-compose.dev.yml`](docker-compose.dev.yml), CI and [`ops/docker-compose.yml`](ops/docker-compose.yml) |
| Caddy | `2.11.9` | `caddy:2.11.9-alpine` in [`ops/docker-compose.yml`](ops/docker-compose.yml) |

The Flutter and Dart versions for the client are listed in [hexablock-app](https://github.com/DanielHaro28/hexablock-app#versions).

### Run locally

Requirements: Node.js (see [`.nvmrc`](.nvmrc)), npm and Docker.

1. Copy the example environment file and install dependencies (this also installs the `commit-msg` hook via `lefthook`).

   ```bash
   cp .env.example .env    # fill in JWT_SECRET and other values; .env is never committed
   npm ci
   npx prisma generate     # generates the Prisma Client into src/prisma/generated
   ```

2. Start PostgreSQL on `localhost:5433`, apply migrations and run the API in watch mode.

   ```bash
   docker compose -f docker-compose.dev.yml up -d postgres
   npx prisma migrate deploy
   npm run start:dev       # API on http://localhost:3000
   ```

3. Alternatively, build and run both PostgreSQL and the containerized API together:

   ```bash
   docker compose -f docker-compose.dev.yml up --build
   ```

Once running, verify `GET http://localhost:3000/health` and open `http://localhost:3000/docs` for Swagger UI.

### Configuration and CORS

Environment variables are documented in [`.env.example`](.env.example). The API validates configuration at startup and refuses to start without a `JWT_SECRET` (at least 32 random bytes) or `DATABASE_URL`.

| Variable | Purpose |
|---|---|
| `NODE_ENV`, `PORT` | Runtime environment (`development` / `production`) and HTTP listen port (default `3000`) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Credentials and database name required by [`docker-compose.dev.yml`](docker-compose.dev.yml) |
| `DATABASE_URL` | PostgreSQL connection string (`localhost:5433` in local dev compose) |
| `JWT_SECRET`, `JWT_EXPIRES_IN_SECONDS` | HS256 signing secret and access-token lifetime (default `86400` s) |
| `PROBLEM_BASE_URI` | Public base URI for RFC 9457 `type` fields (`<PROBLEM_BASE_URI><code>`) |
| `THROTTLE_LIMIT`, `THROTTLE_AUTH_LIMIT` | Per-minute IP rate limits for general routes (default `100`) and `/v1/auth/*` (default `5`) |
| `CORS_ALLOWED_ORIGINS` | Comma-separated browser origins (e.g. `http://localhost:8080` for Flutter Web; empty disables CORS) |
| `TRUST_PROXY_HOPS` | Set to `1` behind Caddy in production so rate limiting uses the client IP; `0` locally |
| `METRICS_BUDGET_MS` | Threshold in milliseconds for `MetricsAspect` slow-execution warnings (default `500`) |

## Architecture

Read inward from infrastructure through adapters and application to the domain. For example, `ProgressModule` registers `ProgressController`, NestJS injects `SyncProgressUseCase` through `SYNC_PROGRESS`, and that use case calls `ProgressConsolidator`. Every architecture arrow is solid and means “uses” (`usa` in the Spanish diagram labels). Light green boxes identify application ports.

Click a preview for the full-size diagram. The overview shows a selection of connections for readability; the [offline viewer](docs/diagrams/d2/index.html?raw=true) lists additional dependencies across modules (for example, search for `AdminController` and follow `GetAdminLogsUseCase` to the `ILogBufferReader` port).

[![API architecture and external dependencies](docs/diagrams/d2/architecture.svg)](docs/diagrams/d2/architecture.svg?raw=true)

[D2 source](docs/diagrams/d2/architecture.d2) · [Circular layout](docs/diagrams/d2/rings.mjs)

Only reviewed mappers and repositories may depend directly on the domain (3 → 1). Other adapters use application contracts, for example `RolesGuard → AccessPolicy → ForbiddenError`. ESLint and both diagram generators share the [reviewed files](tools/adapter-boundaries.js), including read-only repositories and the cursor mapper.

Each business module under `src/modules/<module>/` is organized into four Clean Architecture layers:

1. **`domain/` (Layer 1 · Entities):** Pure TypeScript domain entities, policies, consolidators and variant registries with zero imports from NestJS, Prisma or infrastructure libraries.
2. **`application/` (Layer 2 · Use cases):** One class per use case implementing `UseCase<I, O>`, plus outbound port interfaces (`IUserRepository`, `IProgressRepository`, `ILevelCatalog`, etc.).
3. **`presentation/` and `infrastructure/` (Layer 3 · Adapters):** Inbound HTTP controllers, DTOs and guards in `presentation/`; outbound Prisma repositories, Ajv schema checkers, `argon2` hasher and JWT adapters in `infrastructure/`.
4. **Composition & frameworks (Layer 4):** `src/main.ts`, `src/app.setup.ts`, `src/prisma/prisma.service.ts` and each `*.module.ts` binding ports to adapters.

The business modules are `admin`, `auth`, `users`, `progress`, `leaderboard`, `levels`, `wallet` and `health`, supported by `common` and `prisma`. [`eslint.config.js`](eslint.config.js) enforces inward dependency direction and prevents any module from importing another module's `infrastructure/`.

A typical `PUT /v1/me/progress/{gameId}` request enters through Caddy (production) and passes through `correlationIdMiddleware`, access logging, `helmet`, optional CORS, a 100 KB JSON body limit, `@nestjs/throttler`, the global JWT guard and `ValidationPipe` before reaching `ProgressController`. The controller delegates to `SyncProgressUseCase` (wrapped in AOP aspects), which validates the payload against the JSON Schema, checks plausibility via `PlausibilityPolicy` and `ILevelCatalog`, consolidates device and server progress in `ProgressConsolidator`, and commits progress and ranked best attempts inside a `PrismaTransactionRunner` transaction.

### Class search

**[Download the searchable viewer](docs/diagrams/d2/index.html?raw=true)** and open the saved HTML file in a current browser (its UI labels are in Spanish). Both SVGs are compressed inside the file and work offline.

1. In **Arquitectura** or **Clases**, click a box or search by name. Select **Entrantes** to see callers or **Salientes** to see dependencies.
2. In **Arquitectura**, select **Ver atributos y métodos** to open the class declaration. In **Clases**, the selected type’s connections are highlighted.
3. Try `PasswordPolicy`: click its gray `RegisterUserUseCase` reference to see the caller, then use **Volver** to return. Drag to pan, scroll to zoom and select **Ajustar** to fit the whole diagram.

[![Domain, application, adapters and infrastructure with declared members](docs/diagrams/d2/classes.svg)](docs/diagrams/d2/classes.svg?raw=true)

[D2 source](docs/diagrams/d2/classes.d2) · [Earlier layer diagram (Mermaid)](docs/diagrams/capas.mmd) · [General class diagram (PlantUML)](docs/diagrams/clases.puml) · [Domain and use cases (PlantUML)](docs/diagrams/clases-dominio.puml)

Each box lists declared members (`+` public, `-` private, `#` protected), base types and implemented interfaces. Teal arrows identify use cases resolved through NestJS injection tokens, and **gray boxes** link to declarations in other layers or modules.

| UML relationship | Symbol and example |
|---|---|
| Association | Solid line with an open arrow (`SyncProgressUseCase` → `ProgressConsolidator`). |
| Aggregation | Hollow diamond at the whole (`ShopCatalog` groups `ShopItem` instances). |
| Composition | Filled diamond at the owner (`CacheAspect` owns its private `Entry` records). |
| Inheritance | Solid line with a hollow triangle at the base class (`DomainError`). |
| Interface implementation | Dashed line with a hollow triangle at the interface (`IUserRepository`). |

<details>
<summary>Diagram generation and extractor details</summary>

- **Cross-module references:** When a declaration has only incoming references from other blocks, its block also shows callers in gray. Both views preserve relationship direction and the sidebar counts each source/target pair once.
- **Extractor behavior:** The [dependency extractor](docs/diagrams/d2/dependencies.mjs) resolves TypeScript references, implemented ports, NestJS factory tokens, local type aliases, helper functions and constants (indirect references are labeled `vía` in the sidebar). `configureApp` has its own box for global middleware, filters and interceptors; generated Prisma types are excluded. Ownership annotations in `dependencies.mjs` are checked against actual references—review them when object lifetimes change.
- **Regenerating diagrams:** Install D2 0.11.0 and run `node docs/diagrams/d2/render.mjs` from the repository root to rebuild both D2 files, SVGs and the offline viewer. Update external connections in `rings.mjs` when deployment changes. See the [companion guide for the Flutter app](docs/diagrams/d2/Contexto-diagramas-APP.md) for the corresponding APP diagram conventions.

</details>

### Data model

[![Honeycomb Buzzle API entity-relationship diagram](docs/diagrams/datos.png)](docs/diagrams/datos.png)

[Open the ER diagram](docs/diagrams/datos.png) · [Mermaid source](docs/diagrams/datos.mmd) · [Data architecture details](docs/architecture/ARQ-04-API-DATOS.md)

PostgreSQL stores six tables managed through Prisma migrations (`prisma/schema.prisma`): `users` (case-insensitive `email` and `display_name`, `argon2id` hash, `role`), `progress` (JSONB sections per `user_id` and `game_id`), `best_attempts` (indexed per-level and global ranking rows, including power-free `ranked_*` columns), `levels` (validated JSONB level documents with monotonic `change_seq` for cursor sync), `spend_entries` (client-generated UUID primary key for idempotent wallet spends) and `user_level_entitlements` (preserved monotonic reward floors per user and level when a published level's economic fields or order change).

## Design patterns

The excerpts below are taken from the linked TypeScript files.

| Creational pattern | Code | Why it fits |
|---|---|---|
| [Registry](src/modules/progress/domain/progress-variant-registry.ts) | `export type ProgressVariantStrategies = Readonly<Record<GameId, IProgressVariantStrategy>>;` | Maps every `GameId` to its strategy at compile time; adding a variant fails type-checking until registered. |
| [Singleton scope](src/prisma/prisma.service.ts) | `export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy` | NestJS shares a single database connection pool across repositories and manages connect/disconnect lifecycle hooks. |

| Structural pattern | Code | Why it fits |
|---|---|---|
| [Decorator](src/common/application/aspects/logging.aspect.ts) | `export class LoggingAspect<I, O> implements UseCase<I, O>` | Adds redacted logging around any use case without modifying application logic. |
| [Proxy](src/common/application/aspects/cache.aspect.ts) | `if (cached !== undefined && cached.expiresAt > now) return cached.answer;` | Caches public `GetLeaderboardPage` responses for 30 s with bounded capacity and in-flight deduplication. |
| [Adapter](src/modules/auth/infrastructure/argon2-password-hasher.ts) | `export class Argon2PasswordHasher implements IPasswordHasher` | Adapts the `argon2` library to the application's `IPasswordHasher` port with OWASP-recommended parameters. |

| Behavioral pattern | Code | Why it fits |
|---|---|---|
| [Strategy](src/modules/leaderboard/domain/ranking-policy-registry.ts) | `export interface IRankingVariantStrategy` | Separates ranking rules per variant and scope (`global` vs `level`) so leaderboard use cases never branch on `gameId`. |
| [Template Method](src/modules/levels/application/level-validator.ts) | `const errors = [...this.checkId(level), ...this.checkStructure(level)];` | Fixes the validation sequence (JSON Schema, level ID format, then variant-specific structural rules). |
| [Chain of Responsibility](src/app.setup.ts) | `app.useGlobalFilters(new GlobalExceptionFilter(config.problemBaseUri));` | NestJS chains middleware, throttler, guards, pipes and the global exception filter before and after handlers. |

## SOLID principles

| Principle | Example from the API | Design decision |
|---|---|---|
| Single responsibility | [`SyncProgressUseCase`](src/modules/progress/application/sync-progress.use-case.ts) orchestrates the sync flow while `ProgressConsolidator` merges results and `PrismaProgressRepository` persists them. | Consolidation rules can evolve alongside the Flutter app without touching Prisma persistence. |
| Open/closed | [`rankingVariantStrategies`](src/modules/leaderboard/domain/ranking-policy-registry.ts) maps each `GameId` to an `IRankingVariantStrategy` (`satisfies` / `Record<GameId, ...>`). | A new game variant registers its own strategy without modifying `GetLeaderboardUseCase` or `GetLeaderboardPageUseCase`. |
| Liskov substitution | [`IRankingPolicy`](src/modules/leaderboard/domain/ranking-policies.ts) is implemented by `EndlessRanking`, `FitLevelRanking`, `SortLevelRanking` and `LevelsGlobalRanking`. | Leaderboard queries sort and format rows uniformly through any `IRankingPolicy` implementation. |
| Interface segregation | [`IBestAttemptReader`](src/modules/leaderboard/application/best-attempt-reader.ts) exposes read-only ranking queries, separate from `IBestAttemptRepository` in `progress`. | The `leaderboard` module reads best attempts without any ability to mutate progress data. |
| Dependency inversion | [`RegisterUserUseCase`](src/modules/auth/application/register-user.use-case.ts) depends on `IUserRepository`, `IPasswordHasher` and `ITokenIssuer`. | Application logic stays independent of Prisma, `argon2` and JWT libraries; ESLint enforces the boundary. |

## AOP

[`UseCaseAspects`](src/common/config/use-case-aspects.ts) wraps [`UseCase<I, O>`](src/common/application/use-case.ts) implementations in typed decorators at the composition root (`*.module.ts`), keeping controllers unaware of cross-cutting concerns.

```ts
export interface UseCase<I, O> {
  execute(input: I): Promise<O>;
}
```

From the outside in, aspects execute in this order:

1. **Cache** (`CacheAspect`) wraps `GetLeaderboardPage` with a 30 s TTL and a 1,000-entry cap; caller rank is computed separately by `GetLeaderboard`.
2. **Metrics** (`MetricsAspect`) wraps `SyncProgress`, `GetLeaderboard` and `RecordSpends`, logging a warning when execution exceeds `METRICS_BUDGET_MS` (500 ms by default).
3. **Logging** (`LoggingAspect`) wraps every use case, logging `started` (debug), `finished` (info) and `failed` (warn, error name only). `Redactor` sanitizes sensitive keys and tokens in debug logs, is skipped when debug logging is disabled in production, and is turned off completely (`logInput: false`) for `/v1/auth/*`.

`correlationIdMiddleware` and `RequestContextInterceptor` store the request correlation ID in Node's `AsyncLocalStorage`, so HTTP access logs, use-case logs (`instance=<id>`) and RFC 9457 `instance` fields share the same trace identifier.

## Running tests

Run the full verification suite from the repository root (integration, database-backed e2e and coverage runs require `DATABASE_URL` pointing to a migrated PostgreSQL test database; contract verification requires Python 3 — use `python` instead of `python3` on Windows):

```bash
npx prisma validate
npx prisma generate
npm run format:check
npm run lint -- --max-warnings 0
npm run check:traceability
python3 -I docs/contracts/check_contracts.py

npm test
npm run test:integration
npm run test:e2e
npm run test:cov
npm run build
```

| Command | What it does |
|---|---|
| `npm run lint` · `npm run format:check` | ESLint (including Clean Architecture layer import rules and raw-SQL bans) and Prettier |
| `npm run check:traceability` | Verifies that shared rule examples and `SEC-*` controls have matching test `describe` blocks |
| `npm test` | Unit tests for domain rules, use cases and aspects (no database required) |
| `npm run test:integration` | Repository and transaction tests against a real PostgreSQL database (`DATABASE_URL`) |
| `npm run test:e2e` | Full HTTP pipeline tests with Supertest; responses are validated against `openapi.yaml` |
| `npm run test:cov` | Runs unit, integration and e2e tests together with coverage thresholds |
| `npm run build` | Compiles TypeScript to `dist/` |

## Documentation

Project documents under `docs/` are written in Spanish.

- [General API architecture](docs/architecture/ARQ-01-API-GENERAL.md) and [detailed backend design](docs/architecture/ARQ-03-API-DETALLE.md)
- [Data model and Prisma queries](docs/architecture/ARQ-04-API-DATOS.md)
- [OpenAPI 3.1 contract](docs/contracts/openapi.yaml) and [contracts guide](docs/contracts/README.md)
- [Engineering decisions](docs/DECISIONES.md), [security policy](SECURITY.md) and [security baseline](docs/security/SECURITY-BASELINE.md)
- [EC2 deployment checklist](docs/ops/DEPLOY.md) and [testing strategy](docs/testing/ESTRATEGIA-PRUEBAS.md)
- [Documentation index](docs/README.md) and [Flutter app repository](https://github.com/DanielHaro28/hexablock-app)

## AI usage documentation

The team used Claude, Claude Code, Antigravity (Gemini 4 Neon / Flash) and OpenAI Codex (GPT-6) for planning, implementation, diagram generation and review, governed by [`docs/ai/APPROVED-TOOLS.md`](docs/ai/APPROVED-TOOLS.md) and Clean Architecture/security checks in CI. [`AI_USAGE.md`](AI_USAGE.md) logs all 100 entries for this repository (tools, prompts, results, team modifications, detected errors, an estimated ~80–85% AI-assisted share by area and the team reflection).

## Contributing

1. Create a focused branch from an up-to-date `main`, for example `feat/wallet-spends` or `docs/readme-update`.
2. Keep Clean Architecture boundaries intact, validate changes against [`docs/contracts/openapi.yaml`](docs/contracts/openapi.yaml) (use `/paired-change` for shared documents or contract changes) and add tests following [`docs/testing/ESTRATEGIA-PRUEBAS.md`](docs/testing/ESTRATEGIA-PRUEBAS.md).
3. Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) in English for commit messages and PR titles, for example `feat(auth): register a user`. `npm ci` installs a `commit-msg` hook ([`lefthook.yml`](lefthook.yml)) running `commitlint` ([`commitlint.config.js`](commitlint.config.js)), and CI enforces the same rule on PR titles.
4. Run the checks above and open a pull request against `main` using the [PR template](.github/pull_request_template.md).

## Continuous integration and deployment

- [CI](.github/workflows/ci.yml) validates PR titles, Prisma schema generation, Prettier formatting, ESLint architecture rules, unsafe raw-SQL checks, `npm audit`, traceability, unit/integration/e2e coverage against PostgreSQL and the Docker build.
- [Documentation checks](.github/workflows/docs-check.yml) validate IDs, tables, shared documents, binary size limits and OpenAPI/JSON Schema contracts against `hexablock-app`.
- [Deploy](.github/workflows/deploy.yml) builds and pushes the Docker image tagged `sha-<commit>` to GHCR on `main` and triggers [`ops/deploy.sh`](ops/deploy.sh) on EC2 (also supporting manual SHA rollback via `workflow_dispatch`).
- [Health check](.github/workflows/health-check.yml) probes `GET /health` over HTTPS every hour.

<details>
<summary>Deployment configuration for maintainers</summary>

Production runs on AWS EC2 (`t3.small`, Ubuntu 24.04 LTS) with Caddy terminating TLS and forwarding to the API container on an internal Docker network. Deployments run exclusively through GitHub Actions using the `production` environment (restricted to `main`) with these credentials:

| Variable / Secret | Content |
|---|---|
| `EC2_HOST` (secret) | Public hostname of the EC2 instance |
| `EC2_SSH_KEY` (secret) | Restricted ED25519 key for the `deploy` user |
| `EC2_KNOWN_HOSTS` (variable) | Out-of-band pinned SSH host key |

See [`docs/ops/DEPLOY.md`](docs/ops/DEPLOY.md) for the full hardening and verification checklist.

</details>

## License

Released under the [MIT License](LICENSE). Third-party data and referenced algorithms retain their respective licenses and attributions.

### Third-party attributions

All external data lists, algorithms and specifications referenced directly in this repository are credited below and in their respective source files:

| Component | Used in | Source | License / Standard |
|---|---|---|---|
| Common-passwords blocklist (327 entries of ≥15 chars, filtered) | [`common-passwords.ts`](src/modules/auth/domain/common-passwords.ts) | UK NCSC 100k most-used passwords via [SecLists](https://github.com/danielmiessler/SecLists/blob/master/Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt) | MIT (SecLists) |
| Hexagonal axial coordinates, neighbors & cube-distance range | [`topology-geometry.ts`](src/modules/levels/domain/topology-geometry.ts) | A. Patel, *"Hexagonal Grids"*, Red Blob Games, <https://www.redblobgames.com/grids/hexagons/> | Reference algorithm |
| Argon2id hashing parameters (`19 MiB`, `2` iterations, `1` lane) | [`argon2-password-hasher.ts`](src/modules/auth/infrastructure/argon2-password-hasher.ts) | [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) | CC BY-SA 4.0 (OWASP) |
| Problem Details & JSON Pointer escaping | [`problem-details.ts`](src/common/presentation/problem-details.ts), [`json-pointer.ts`](src/common/application/json-pointer.ts) | [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) & [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901) | IETF Standards |
