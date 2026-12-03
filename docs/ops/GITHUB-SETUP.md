# GITHUB-SETUP — Configuración aplicada de GitHub (`hexablock-api` y `hexablock-app`)

| Campo | Valor |
|---|---|
| Estado | **Vigente** (verificado el 2026-12-03 sobre `DanielHaro28/hexablock-api` y `DanielHaro28/hexablock-app`) |
| Fecha | 2026-12-03 |
| Repositorio | `hexablock-api` (`docs/ops/GITHUB-SETUP.md`; documenta la configuración de ambos repositorios) |
| Relacionados | [ADR-001 — Stack tecnológico](../adr/ADR-001-tech-stack.md) §2.4 · [SECURITY-BASELINE](../security/SECURITY-BASELINE.md) §4, §6.2 y §7 · [DECISIONES](../DECISIONES.md) (`D-01`, `D-24`, `D-62`, `D-65`, `D-69`, `D-72`, `D-74`, `D-75`, `D-77`, `D-78`, `D-118`, `D-121`, `D-122`, `D-123`, `D-135`, `D-169`) · `docs/ops/DEPLOY.md` (en `W-05`) |
| Tarea | `G-08` (`DanielHaro28/hexablock-api#18`) |

---

## 1. Propiedad, visibilidad, ajustes generales y tablero (`D-01`, `G-01`, `T-02`, `D-65`)

Ambos repositorios pertenecen a la cuenta personal **`@DanielHaro28`** con GitHub Pro (GitHub Student Developer Pack), en lugar de una organización (`D-01`). En cuentas personales GitHub solo permite un único administrador (el dueño), por lo que `@DanielHaro28` es un **punto único de falla** para cambios de configuración (`ADR-001` §2.4). Este documento registra la configuración exacta verificada en GitHub para que cualquier integrante pueda auditarla o reconstruirla desde cero si hiciera falta migrar los repositorios.

| Ajuste | `DanielHaro28/hexablock-api` | `DanielHaro28/hexablock-app` | Motivo / referencia |
|---|---|---|---|
| Visibilidad | `public` | `public` | Confirmado con el profesor (`P-01`); runners estándar de Actions sin consumo de minutos |
| Rama por defecto | `main` | `main` | Protegida mediante el ruleset `protect-main` (`G-02`) |
| Métodos habilitados en el repo | Squash, Merge commit y Rebase | Squash, Merge commit y Rebase | El ruleset `protect-main` restringe las integraciones en `main` únicamente a `squash` |
| Título y mensaje del *squash* | `COMMIT_OR_PR_TITLE` / `COMMIT_MESSAGES` | `COMMIT_OR_PR_TITLE` / `COMMIT_MESSAGES` | El título del PR se convierte en el commit en `main` y lo valida `pr-title` (`D-123`) |
| Borrado automático de rama tras merge | Desactivado (`false`) | Desactivado (`false`) | Las ramas cerradas se limpian manualmente tras confirmar la integración |
| Auto-merge | Desactivado (`false`) | Desactivado (`false`) | Integración manual tras revisar la checklist del PR |
| Issues / Projects / Wiki | Issues y Projects activos; Wiki activa sin uso | Issues y Projects activos; Wiki activa sin uso | La documentación vive versionada en `docs/` (`D-69`) |

- **Tablero de GitHub Projects (`T-02`, `D-65`):** proyecto de usuario n.º 1 **HexaBlock Suite** (`https://github.com/users/DanielHaro28/projects/1`, privado), vinculado a ambos repositorios. Columnas del campo *Status*: `Backlog` (por defecto) → `Por Hacer` → `En Curso` → `En revision` → `Hecho`, más el campo numérico `Estimación (h)`.

---

## 2. Colaboradores y `CODEOWNERS` (`G-01`, `D-62`, `D-77`, `D-78`, `SEC-AGT-05`)

Los tres integrantes tienen los mismos permisos en ambos repositorios (`G-01`):

| Usuario | Rol en `hexablock-api` | Rol en `hexablock-app` | Rol en Project `HexaBlock Suite` | Alcance |
|---|---|---|---|---|
| `@DanielHaro28` | `admin` | `admin` | Propietario | Único con acceso a Settings, rulesets, Environments, secretos y colaboradores (`D-01`) |
| `@DavidCR20` | `write` | `write` | Escritura | Push a ramas de trabajo, abrir y aprobar PRs, integrar a `main` cumpliendo el ruleset |
| `@dicpc` | `write` | `write` | Escritura | Push a ramas de trabajo, abrir y aprobar PRs, integrar a `main` cumpliendo el ruleset |

### Revisión automática con `.github/CODEOWNERS`

Como los repositorios están en una cuenta personal sin *teams* de organización, `.github/CODEOWNERS` asigna usuarios individuales por área (`D-62`, `D-77`, `D-78`) y para archivos críticos de agentes, seguridad y arquitectura (`SEC-AGT-05`):

| Ruta protegida | En `hexablock-api` | En `hexablock-app` | Propósito |
|---|---|---|---|
| `*` (por defecto) | `@DanielHaro28` | `@DanielHaro28` | Respaldo general |
| `/docs/contracts/` | `@DanielHaro28 @DavidCR20` | `@DanielHaro28 @DavidCR20` | Fuente única y copia del contrato (`D-23`) |
| `/CLAUDE.md`, `/.claude/`, `/.mcp.json`, `/docs/ai/`, `/docs/security/`, `/docs/adr/` | `@DanielHaro28` | `@DanielHaro28` | Control de configuración de agentes y seguridad (`SEC-AGT-05`) |
| `/.github/` | Cubierto por `*` | `@DanielHaro28` | Workflows, plantillas y Dependabot |
| Código por módulo/área | `/prisma/seed/` (`@DanielHaro28 @DavidCR20`) | Rutas por paquete, variante, persistencia, UI, red y diseño | Pedir revisión a quien corresponda (`D-78`) |

> [!NOTE]
> `CODEOWNERS` solicita revisión automáticamente y avisa al responsable, pero **no bloquea** el merge (`require_code_owner_review: false` en `protect-main`, `D-24`).

---

## 3. Protección de `main`: Ruleset `protect-main` (`G-02`, `G-10`, `D-24`)

Ambos repositorios protegen la rama por defecto (`~DEFAULT_BRANCH`, `main`) mediante un **Repository Ruleset** activo y sin excepciones (`bypass_actors: []`, `current_user_can_bypass: never`):

| Parámetro del ruleset | `hexablock-api` | `hexablock-app` |
|---|---|---|
| Nombre e ID | `protect-main` (`27070897`) | `protect-main` (`27080900`) |
| Estado (`enforcement`) | `active` | `active` |
| Rama objetivo (`conditions.ref_name.include`) | `~DEFAULT_BRANCH` (`main`) | `~DEFAULT_BRANCH` (`main`) |
| Actores con *bypass* | Ninguno (`[]`) | Ninguno (`[]`) |
| Regla `deletion` | Activa (prohíbe borrar `main`) | Activa (prohíbe borrar `main`) |
| Regla `non_fast_forward` | Activa (prohíbe *force push*) | Activa (prohíbe *force push*) |
| Regla `required_linear_history` | Activa (historial lineal) | Activa (historial lineal) |
| Regla `pull_request` — métodos permitidos | `["squash"]` | `["squash"]` |
| Regla `pull_request` — aprobaciones requeridas | `0` (`D-24`) | `0` (`D-24`) |
| Regla `pull_request` — `require_code_owner_review` | `false` | `false` |
| Regla `pull_request` — `dismiss_stale_reviews_on_push` | `false` | `false` |
| Regla `pull_request` — `require_last_push_approval` | `false` | `false` |
| Regla `pull_request` — `required_review_thread_resolution` | `false` | `false` |
| Regla `pull_request` — `require_extra_approval_for_unattributed_changes` | `true` | `true` |
| Regla `required_status_checks` — rama al día (`strict`) | `true` | `true` |
| Regla `required_status_checks` — `do_not_enforce_on_create` | `false` | `false` |

### *Status checks* obligatorios (`G-10`)

Todos los *checks* configurados corresponden a GitHub Actions (`integration_id: 15368`):

| Repositorio | *Checks* activos en `protect-main` | Workflow que los emite | Pendiente de activar tras integración |
|---|---|---|---|
| `hexablock-app` | `pr-title`, `flutter`, `apk`, `docs` | `.github/workflows/ci.yml`, `docs-check.yml` | Ninguno |
| `hexablock-api` | `docs` | `.github/workflows/docs-check.yml` | Agregar ya `pr-title` (`.github/workflows/ci.yml` en `main` desde `G-07`) y, al integrar `TEC-04`, `lint`, `test` y `build` |

> [!IMPORTANT]
> **Brecha detectada el 2026-12-03 en `hexablock-api`:** el ruleset `protect-main` solo exige `docs`. El check `pr-title` ya corre en `.github/workflows/ci.yml` de `main` desde `G-07` y conviene agregarlo de inmediato en **Settings → Rules → Rulesets → `protect-main`** sin esperar a `TEC-04`; los checks `lint`, `test` y `build` se agregan al integrar `TEC-04` en `main`.

---

## 4. Environments, secretos y variables (`W-06`, `D-75`, `D-118`, `D-121`, `D-122`, `SEC-WEB-03`, `SEC-MOB-07`)

Ninguno de los dos repositorios tiene secretos ni variables globales a nivel de repositorio (`actions/secrets` y `actions/variables` vacíos). Toda credencial de CI/CD vive aislada dentro de su **GitHub Environment**.

### 4.1 `hexablock-api` → Environment `Production` (`W-06`, `TEC-10`, `SEC-WEB-03`)

Creado en GitHub con el nombre `Production` (GitHub compara nombres de Environment sin distinguir mayúsculas frente a `environment: production` en `.github/workflows/deploy.yml`).

| Propiedad | Configuración aplicada |
|---|---|
| Política de despliegue | `custom_branch_policies: true` (`protected_branches: false`) |
| Ramas permitidas | Únicamente `main` |
| Revisores obligatorios / espera | Ninguno (despliegue continuo automático tras merge a `main`, `TEC-10`) |
| `can_admins_bypass` | `true` |

| Tipo | Nombre | Propósito y origen | Regla de seguridad |
|---|---|---|---|
| Secret | `EC2_HOST` | Dominio público de producción (`hexablock.duckdns.org`) | Solo accesible para el job `deploy` sobre `main` |
| Secret | `EC2_SSH_KEY` | Clave privada ED25519 del par `hexablock-deploy` (`D-118`) | En EC2 solo entra como usuario `deploy` con `restrict,command="/opt/hexablock/deploy.sh"` (`D-121`); sin copia local (`A-02`) |
| Variable | `EC2_KNOWN_HOSTS` | Huella pública SSH de EC2: `hexablock.duckdns.org ssh-ed25519 <clave-publica>` | Obtenida fuera de banda por EC2 Instance Connect o *System Log*; nunca con `ssh-keyscan` (`D-122`, `SEC-WEB-03`). El workflow usa `StrictHostKeyChecking=yes` y `HostKeyAlgorithms=ssh-ed25519` |

> [!NOTE]
> Las credenciales de la aplicación (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET`) **no** están en GitHub Secrets ni en el repositorio; viven únicamente en `/opt/hexablock/.env` en EC2 (`SEC-WEB-04`, `SEC-AGT-09`, `docs/ops/DEPLOY.md`).

### 4.2 `hexablock-app` → Environment `release` (`SEC-MOB-07`, `D-75`)

- **Estado al 2026-12-03:** aún **no creado** en `DanielHaro28/hexablock-app` (`total_count: 0` Environments). Debe crearse antes de publicar el primer tag `v*`.
- **Configuración requerida por `.github/workflows/release.yml` y `SEC-MOB-07`:**
  - Política de despliegue restringida a tags `v*` (`Deployment branches and tags` → `v*`).
  - Cuatro secretos: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`.
  - El dueño conserva una copia fuera de línea del archivo `.jks` (`SEC-MOB-07`, `D-75`).

---

## 5. Seguridad del repositorio, Dependabot y Actions (`G-03`, `G-05`, `G-06`, `D-74`, `SEC-WEB-02`, `SEC-WEB-03`, `SEC-WEB-04`)

### 5.1 Controles de seguridad en GitHub

| Control en Settings | `hexablock-api` | `hexablock-app` | Referencia |
|---|---|---|---|
| *Secret scanning* | `enabled` | `enabled` | `G-03`, `SEC-WEB-04` |
| *Secret scanning push protection* | `enabled` | `enabled` | `G-03`, `SEC-WEB-04` |
| *Non-provider patterns* / *validity checks* | `disabled` | `disabled` | — |
| *Dependabot alerts* | `enabled` | `enabled` | `G-03`, `SEC-WEB-02` |
| *Dependabot security updates* | `enabled` | `enabled` | `G-03`, `SEC-WEB-02` |
| *Private vulnerability reporting* | `enabled` | `enabled` | `G-05`, `D-74`, `SECURITY.md` |
| Permisos por defecto de `GITHUB_TOKEN` | `read` (`can_approve_pull_request_reviews: false`) | `read` (`can_approve_pull_request_reviews: false`) | `SEC-WEB-03` |
| Aprobación de workflows desde forks | `all_external_contributors` | `all_external_contributors` | `G-06`, `SECURITY-BASELINE` §7 |

### 5.2 Configuración de Dependabot (`.github/dependabot.yml`, `G-03`)

Ambos repositorios ejecutan actualizaciones de versión **semanales los lunes** (`open-pull-requests-limit: 5` por ecosistema) con prefijos compatibles con Conventional Commits (`D-135`):

| Repositorio | Ecosistema | Directorio | Prefijo / alcance | Agrupación |
|---|---|---|---|---|
| `hexablock-api` | `npm` | `/` | `chore` (`include: scope`) → `chore(deps)` | Grupo `npm` (`minor`, `patch`) |
| `hexablock-api` | `docker` | `/` | `chore` (`include: scope`) → `chore(deps)` | Sin grupo |
| `hexablock-api` | `github-actions` | `/` | `ci` (`include: scope`) → `ci(deps)` | Grupo `actions` (`*`) |
| `hexablock-app` | `pub` | `/` | `chore` (`include: scope`) → `chore(deps)` | Grupo `pub` (`minor`, `patch`) |
| `hexablock-app` | `npm` | `/` | `chore` (`include: scope`) → `chore(deps)` | Grupo `npm` (`minor`, `patch`; tooling de commits `D-123`) |
| `hexablock-app` | `github-actions` | `/` | `ci` (`include: scope`) → `ci(deps)` | Grupo `actions` (`*`) |

### 5.3 Inventario de workflows y permisos mínimos (`SEC-WEB-03`)

Ningún workflow usa `pull_request_target` ni omite `permissions:` explícitos:

| Repositorio | Workflow | Disparadores | Permisos máximos declarados |
|---|---|---|---|
| `hexablock-api` | `.github/workflows/ci.yml` | `pull_request`, `push` (`main`) | `contents: read` (`pr-title`; `TEC-04` añade `lint`, `test`, `build`) |
| `hexablock-api` | `.github/workflows/docs-check.yml` | `pull_request`, `push` (`main`) | `contents: read` |
| `hexablock-api` | `.github/workflows/deploy.yml` | `push` (`main`), `workflow_dispatch` | `contents: read` (raíz/deploy) y `packages: write` (solo en `build-and-push` para GHCR) |
| `hexablock-api` | `.github/workflows/health-check.yml` | `schedule` (`0 * * * *`), `workflow_dispatch` | `{}` (sin permisos sobre el repositorio) |
| `hexablock-app` | `.github/workflows/ci.yml` | `pull_request`, `push` (`main`) | `contents: read` |
| `hexablock-app` | `.github/workflows/docs-check.yml` | `pull_request`, `push` (`main`) | `contents: read` |
| `hexablock-app` | `.github/workflows/release.yml` | `push` (tags `v*`) | `contents: read` (raíz), `contents: write` (solo en `apk` para publicar el Release) |

---

## 6. Flujo de PRs, plantillas y Conventional Commits (`G-07`, `G-09`, `D-123`, `D-135`, `D-169`)

- **Plantilla de PR (`.github/pull_request_template.md`, `G-09`):** exige describir el cambio, enlazar el Issue (`Closes #<n>`), citar historia y reglas, marcar la autorrevisión (pruebas AAA, arquitectura, JWT/sin correos, contrato, sin secretos, `AI_USAGE.md`, revisión de pruebas de IA `D-59`), anotar opcionalmente `- Real hours:` (`D-169`) y marcar la casilla de cambios sensibles si toca `CLAUDE.md`, `.claude/`, `.github/workflows/`, `ops/` o `docs/security/` (`SEC-AGT-05`).
- **Plantillas de Issues (`.github/ISSUE_TEMPLATE/`):** `story.yml`, `task.yml`, `bug.yml` y `config.yml` (en `hexablock-api` y `hexablock-app`).
- **Conventional Commits (`G-07`, `D-123`, `D-135`):**
  - Local: `lefthook.yml` instala el hook `commit-msg` al correr `npm ci` (`npx --no-install commitlint --edit {1}`).
  - CI: el job `pr-title` valida el título del PR con la misma configuración (`commitlint.config.js` en la API, `commitlint.config.mjs` en la app), porque *squash merge* usa el título del PR como mensaje en `main`.
  - Reglas compartidas: `@commitlint/config-conventional` con `scope-case: kebab-case` e ignorado exclusivo para títulos de Dependabot (`^(chore|ci)\(deps(-dev)?\): (Bump|Update) `, `D-135`).

---

## 7. Contingencia, reconstrucción y auditoría

### 7.1 Pasos para recrear la configuración en un repositorio nuevo o migrado

Si la cuenta dueña falla o se migran los repositorios a otra cuenta/organización, aplica estos pasos en orden en cada repo:

1. **Repositorio base:** crear o importar el repositorio como **público** con rama por defecto `main` y habilitar *Squash merging* (`COMMIT_OR_PR_TITLE` / `COMMIT_MESSAGES`).
2. **Colaboradores:** en **Settings → Collaborators**, invitar a los otros dos integrantes con rol **`Write`** (en una organización, usar un equipo con rol *Write* o *Maintain* sin dar *Admin* innecesario).
3. **Seguridad y reporting:** en **Settings → Code security** (o *Advanced Security*), activar **Private vulnerability reporting**, **Dependabot alerts**, **Dependabot security updates**, **Secret scanning** y **Push protection** (`G-03`, `G-05`).
4. **Actions:** en **Settings → Actions → General**:
   - *Workflow permissions*: **Read repository contents and packages permissions** (sin permiso para aprobar PRs).
   - *Fork pull request workflows from outside collaborators*: **Require approval for all outside collaborators** (`G-06`).
5. **Ruleset `protect-main`:** en **Settings → Rules → Rulesets → New branch ruleset**:
   - Nombre `protect-main`, *Enforcement status*: `Active`, *Target branches*: `Default branch`, sin *bypass*.
   - Activar: *Restrict deletions*, *Require linear history*, *Block force pushes*, *Require a pull request before merging* (0 aprobaciones requeridas, método permitido únicamente **Squash**, *Require extra approval for unattributed changes* activo) y *Require status checks to pass* (*Require branches to be up to date before merging* activo, checks de §3).
6. **Environments y secretos:**
   - En `hexablock-api`: crear el Environment **`Production`**, limitar *Deployment branches* solo a `main`, añadir los secretos `EC2_HOST` y `EC2_SSH_KEY` y la variable `EC2_KNOWN_HOSTS` siguiendo `docs/ops/DEPLOY.md` (en `W-05`).
   - En `hexablock-app`: crear el Environment **`release`**, limitar *Deployment tags* a `v*` y añadir `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD` desde la copia fuera de línea del dueño (`SEC-MOB-07`).
7. **Tablero:** crear o re-vincular el proyecto en GitHub Projects con las columnas de §1 y el campo `Estimación (h)`.

### 7.2 Transferencia o mitigación organizacional del punto único de falla

- Si el proyecto continúa después de la entrega académica, transferir ambos repositorios a una **GitHub Organization** gratuita (conserva los repos públicos con minutos ilimitados de Actions) y designar al menos **dos propietarios (`Owner`)**, manteniendo `protect-main` sin *bypass*.
- Para rotar la clave SSH de despliegue (`EC2_SSH_KEY`) o actualizar `EC2_KNOWN_HOSTS` al recrear EC2, seguir los procedimientos operativos de `docs/ops/DEPLOY.md`.

### 7.3 Comandos de auditoría rápida (`gh api`)

Ejecutar en solo lectura desde una sesión autenticada de `gh` (sin imprimir valores secretos) para verificar ambos repositorios antes de la defensa (`T-07`):

```bash
for repo in DanielHaro28/hexablock-api DanielHaro28/hexablock-app; do
  echo "=== $repo ==="
  gh api "repos/$repo" --jq '{visibility, default_branch, security_and_analysis}'
  gh api "repos/$repo/collaborators" --jq '[.[] | {login, role_name}]'
  gh api "repos/$repo/rulesets" --jq '[.[] | {id, name, enforcement}]'
  gh api "repos/$repo/actions/permissions/workflow"
  gh api "repos/$repo/actions/permissions/fork-pr-contributor-approval"
  gh api "repos/$repo/private-vulnerability-reporting"
  gh api "repos/$repo/environments" --jq '[.environments[] | {name, protection_rules}]'
done

# Verificar que no existan secretos globales a nivel de repositorio y solo los nombres esperados en Production:
gh api repos/DanielHaro28/hexablock-api/actions/secrets --jq '.total_count'
gh api repos/DanielHaro28/hexablock-app/actions/secrets --jq '.total_count'
gh api repos/DanielHaro28/hexablock-api/environments/Production/secrets --jq '[.secrets[].name]'
gh api repos/DanielHaro28/hexablock-api/environments/Production/variables --jq '[.variables[].name]'
```
