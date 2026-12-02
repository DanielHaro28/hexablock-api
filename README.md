# hexablock-api
HexaBlock Suite – NestJS REST API: auth, progress sync, leaderboards and levels

## Versions

Exact versions used by the team, by CI and in production (R-01). Upgrading any of them is a PR that changes this table and the files where it is pinned.

| Tool | Version | Notes |
|---|---|---|
| Node.js | 26 LTS (26.13.1 when this was written) | Active LTS until 27-10-2027 (ADR-001 §2.2). T-04 pins it in `.nvmrc`, `engines` in `package.json`, the Docker image (`node:26-alpine`) and CI |
| NestJS | 12.5.0 | `@nestjs/*` packages, pinned by `package-lock.json` (T-04) |
| Prisma ORM | 7.10.1 (`prisma` and `@prisma/client`) | Prisma ORM 7, not 8 (D-89) |
| PostgreSQL | 18.7 | `postgres:18.7-alpine` in `docker-compose.yml`, the CI service container and EC2 |
| Caddy | 2.11.9 | `caddy:2.11.9-alpine` in `ops/docker-compose.yml` (HTTPS reverse proxy, ADR-001 §2.3) |

The app versions (Flutter, Dart) are in the README of [hexablock-app](https://github.com/DanielHaro28/hexablock-app#versions).

## Getting started

Requirements: Node.js (see `.nvmrc`), npm and Docker.

```bash
cp .env.example .env                                       # then fill in the values; .env is never committed
npm ci                                                     # also installs the commit-msg hook (D-123)
npx prisma generate                                        # creates the Prisma Client in src/prisma/generated
docker compose -f docker-compose.dev.yml up -d postgres    # PostgreSQL on localhost:5433
npx prisma migrate deploy                                  # applies the migrations
npm run start:dev                                          # API on http://localhost:3000
```

Once it runs: `GET /health` (API and database) and the Swagger UI in `/docs`, generated from [`docs/contracts/openapi.yaml`](docs/contracts/openapi.yaml). Every error is Problem Details (RFC 9457) with a `code`.

Accounts: `POST /v1/auth/register` creates an account and starts the session (JWT of 24 hours). Passwords are 15 to 128 characters, hashed with argon2id, and checked against a list of common passwords (D-52); the e-mail and the display name are unique ignoring case. `POST /v1/auth/login` answers the same 401 for an unknown e-mail and a wrong password. Registration and login are limited to 5 attempts per minute per IP. `GET /v1/levels` is public: it delivers the levels of a variant and topology that changed after a cursor (pages of up to 100; the `nextCursor` of one answer is the `cursor` of the next). `POST /v1/levels` and `PUT /v1/levels/{id}` publish and update a level and are only for the `ADMIN` role: the level goes through `level.schema.json` and the structural rules of its variant, a new id must be free and an update needs a higher version (levels are never deleted). `GET /v1/me/progress` gives the progress of every variant and topology of the caller; the user is always the one of the token. Every other route needs `Authorization: Bearer <token>`: a global guard denies by default, and only register, login and health are marked `@Public()`.

| Command | What it does |
|---|---|
| `npm run lint` · `npm run format:check` | ESLint (includes the Clean Architecture import rules) and Prettier |
| `npm test` | Unit tests (no database) |
| `npm run test:e2e` | HTTP tests of the whole application with the real global pipeline; responses are checked against `openapi.yaml`. They use fakes for the database when they can; the ones that store data (`register.spec.ts`) need `DATABASE_URL` like the integration tests |
| `npm run test:integration` | Tests against a real PostgreSQL (`DATABASE_URL` must point to a test database that has the migrations) |
| `npm run test:cov` | All tests with the coverage thresholds of D-58 |
| `npm run build` | Compiles to `dist/` |

Commit messages follow Conventional Commits in English: `npm ci` installs a `commit-msg` hook (`lefthook.yml`) that runs `commitlint` (`commitlint.config.js`), and the `pr-title` job of `.github/workflows/ci.yml` checks the PR title with the same rules, because squash merges use it as the commit on `main`.

Source layout and layers: [`docs/architecture/ARQ-01-API-GENERAL.md`](docs/architecture/ARQ-01-API-GENERAL.md).
