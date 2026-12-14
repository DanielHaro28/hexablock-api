# 05 — Matriz de trazabilidad · API (`hexablock-api`)

| Campo | Valor |
|---|---|
| Estado | Borrador para revisión del equipo |
| Fecha | 2026-11-11 |
| Repositorio | `hexablock-api`. La matriz de la app está en el mismo archivo de `hexablock-app` |

**Regla de mantenimiento:** todo PR que agregue o cambie un RF, una HU, una RN o un ejemplo actualiza esta matriz en el mismo PR. Si el cambio está en un documento **compartido**, se actualiza también la matriz de la app.

---

## 1. Enunciado → requisitos

| Enunciado | Qué pide | RF / RNF |
|---|---|---|
| §5.2 (1) | Registro e inicio de sesión con JWT | RF-70, RF-71, RNF-41 |
| §5.2 (2) | Sincronización de progreso por `gameId` | RF-72, RF-93 |
| §5.2 (3) | Ranking por `gameId` y por nivel | RF-74 |
| §5.2 (4) | Obtener y actualizar niveles con esquema genérico | RF-80, RF-81, RF-82 |
| §5.2 (5) | Swagger / OpenAPI | RF-90 |
| §5.2 (6) | Errores HTTP consistentes | RF-91 |
| §3.4 | Arquitectura limpia (aplicada al backend por coherencia) | RNF-12 |
| §3.6 | Pruebas y CI | RNF-21 a 26 |
| §6 | README en inglés y Conventional Commits | RNF-60, RNF-26 |
| §7 | Documentación del uso de IA | RNF-62 |
| §9 | Participación individual | RNF-63 |
| Cátedra | Backend siempre desplegado | RNF-32, RNF-36, RF-92 |
| Profesor (P-08) | Modo invitado y offline-first (el servidor consolida sin perder datos) | RF-72 |
| SECURITY-BASELINE | Controles de seguridad del backend | RNF-40, RNF-41, RF-93 |

## 2. Requisitos → historias → reglas → ejemplos

| RF | Historias | Reglas | Ejemplos (→ pruebas) | Pruebas |
|---|---|---|---|---|
| RF-70 | API-01 | RN-COM-109, SEC-API-02, 03, 04 | — | `test/unit/modules/auth/*.spec.ts`, `test/integration/users/prisma-user-repository.spec.ts`, `test/e2e/register.spec.ts` |
| RF-71 | API-02 | SEC-API-01, 02, 04 | — | `test/unit/modules/auth/login.use-case.spec.ts`, `test/unit/modules/auth/jwt-token-verifier.spec.ts`, `test/e2e/login.spec.ts`, `test/e2e/auth-guard.spec.ts` |
| RF-72 | API-03 | RN-COM-80, 83, 84, 86, 90, SEC-API-01 | E-COM-2 | `test/unit/modules/progress/progress-consolidator.spec.ts`, `test/unit/modules/progress/get-progress.use-case.spec.ts`, `test/integration/progress/prisma-progress-repository.spec.ts`, `test/e2e/progress-read.spec.ts`, `test/unit/modules/progress/sync-progress.use-case.spec.ts`, `test/integration/progress/prisma-transaction-runner.spec.ts`, `test/e2e/progress-sync.spec.ts` |
| RF-74 | API-04 | RN-COM-100 a 107 | E-COM-3 | `test/unit/modules/leaderboard/ranking-policies.spec.ts`, `test/unit/modules/leaderboard/get-leaderboard.use-case.spec.ts`, `test/unit/common/cache.aspect.spec.ts`, `test/unit/modules/auth/jwt-auth.guard.spec.ts`, `test/integration/leaderboard/prisma-best-attempt-reader.spec.ts`, `test/e2e/leaderboard.spec.ts` |
| RF-80 | LVL-01 | RN-COM-70, 72, 75, 77 | — | `test/unit/modules/levels/*.spec.ts`, `test/integration/levels/prisma-level-repository.spec.ts`, `test/e2e/levels.spec.ts` |
| RF-81 | LVL-02 | RN-COM-70, 71, SEC-API-05 | — | `test/e2e/level-admin.spec.ts`, `test/e2e/roles.spec.ts`, `test/unit/modules/levels/upsert-level.use-case.spec.ts`, `test/unit/modules/levels/publish-bundled-levels.use-case.spec.ts`, `test/unit/modules/levels/file-bundled-level-source.spec.ts`, `test/unit/modules/levels/bundled-levels-copy.spec.ts`, `test/integration/levels/publish-bundled-levels.spec.ts`, `test/integration/levels/seed-module.spec.ts` (D-61) |
| RF-82 | LVL-02 | RN-COM-71, 76, RN-HF-12 (a–e, g), RN-HF-14 (a, d, h, i), RN-HS-12, 13 | E-HF-NIVEL (y sus variaciones a y d), E-HF-7 (la parte estructural: h) | `test/unit/modules/levels/fit-level-rules.spec.ts` (RN-HF-14 y E-HF-7), `test/unit/modules/levels/topology-geometry.spec.ts` (RN-HF-14 h), `test/unit/modules/levels/sort-level-rules.spec.ts` (RN-HS-13), `test/unit/modules/levels/default-boards.spec.ts`, `test/unit/modules/levels/level-validator.spec.ts` (RN-HS-13, RN-HF-14), `test/unit/modules/levels/ajv-level-schema-checker.spec.ts`, `test/e2e/level-admin.spec.ts` |
| RF-111 | ECO-03 | RN-ECO-10 a 14, 20 a 22, 30 a 36, RN-TND-02 a 04, 10 a 13, SEC-API-01 | E-ECO-1 a 5, E-TND-1 a 3 | `test/unit/modules/wallet/reward-policy.spec.ts`, `wallet.spec.ts`, `spend-validator.spec.ts`, `economy-json.spec.ts`, `shop-json.spec.ts`, `get-wallet.use-case.spec.ts`, `record-spends.use-case.spec.ts`, `ajv-spend-schema-checker.spec.ts`, `test/integration/wallet/prisma-spend-store.spec.ts`, `test/integration/levels/prisma-level-catalog.spec.ts` (D-274), `test/e2e/wallet.spec.ts`, `test/e2e/catalog-rewards.spec.ts` |
| RF-112 | ECO-04 | RN-COM-100, 116 | E-COM-2, E-COM-3 (siguen pasando) | `test/unit/modules/progress/progress-consolidator.spec.ts`, `test/unit/modules/progress/ranked-results.spec.ts`, `test/unit/modules/progress/sync-progress.use-case.spec.ts`, `test/integration/progress/prisma-transaction-runner.spec.ts`, `test/integration/leaderboard/prisma-best-attempt-reader.spec.ts`, `test/integration/prisma/data-model.spec.ts` (la copia de la migración), `test/e2e/progress-sync.spec.ts`, `test/e2e/leaderboard.spec.ts` |
| RF-90 | TEC-05 | D-23 | — | `test/e2e/health-and-docs.spec.ts`, `test/unit/common/openapi/openapi-document.spec.ts` |
| RF-91 | TEC-05 | D-51, SEC-API-03, 04, 08, SEC-WEB-07 | — | `test/unit/common/presentation/*.spec.ts`, `test/e2e/pipeline.spec.ts`, `test/e2e/throttling.spec.ts`, `test/e2e/cors.spec.ts` |
| RF-92 | TEC-05, TEC-10 | — | — | `test/unit/modules/health/check-health.use-case.spec.ts`, `test/integration/health/prisma-health-probe.spec.ts`, `test/e2e/health-and-docs.spec.ts`, `test/unit/ops/deploy-script.spec.ts`, `test/unit/ops/deploy-config.spec.ts`, `.github/workflows/deploy.yml`, `.github/workflows/health-check.yml` |
| RF-93 | API-03 | RN-COM-108, SEC-API-06 | — | `test/unit/modules/progress/plausibility-policy.spec.ts`, `test/unit/modules/progress/ajv-progress-schema-checker.spec.ts`, `test/integration/levels/prisma-level-catalog.spec.ts`, `test/e2e/progress-sync.spec.ts` |

**Historias sin RF (solo RNF):**
- **TEC-04** (RNF-23 a 26; SEC-API-09, 10; SEC-WEB-02, 03, 05, 06): `.github/workflows/ci.yml`, `.github/workflows/docs-check.yml`, `tools/check-traceability.js`, `test/unit/ops/ci-workflow.spec.ts`, `test/unit/ops/check-traceability.spec.ts`, `test/unit/common/presentation/access-log.spec.ts`.
- **TEC-10** (RNF-32, 36): `ops/docker-compose.yml`, `ops/deploy.sh`, `.github/workflows/deploy.yml`, `.github/workflows/health-check.yml`, `test/unit/ops/deploy-config.spec.ts`, `test/unit/ops/deploy-script.spec.ts`.

**RF solo de la app** (en `hexablock-app`): RF-01 a 64, RF-73 (usa RF-72 del servidor), RF-75, RF-83, RF-94 a 110 (poderes, miel, tienda y modificadores; RF-96 y RF-100 usan RF-111 y RF-112 del servidor).

## 3. Ejemplos → pruebas

| Ejemplo | Documento | Qué prueba | Prueba |
|---|---|---|---|
| E-COM-2 | `02-RN-CUENTA-PROGRESO-RANKING.md` | Consolidación: unión, máximo y mejor intento; repetirla no cambia nada. **Mismos datos que en la app** | `test/unit/modules/progress/progress-consolidator.spec.ts`, `test/unit/modules/progress/sync-progress.use-case.spec.ts`, `test/e2e/progress-sync.spec.ts` |
| E-COM-3 | `02-RN-CUENTA-PROGRESO-RANKING.md` | Orden del ranking por nivel (Fit y Sort) | `test/unit/modules/leaderboard/ranking-policies.spec.ts`, `test/integration/leaderboard/prisma-best-attempt-reader.spec.ts`, `test/e2e/leaderboard.spec.ts` |
| E-HF-NIVEL | `02-RN-NIVELES.md` | Nivel válido aceptado; variaciones que fallan (a) y (d) → 400. La variación que falla (f) **pasa** en el backend (se valida en la app) | `test/unit/modules/levels/fit-level-rules.spec.ts`, `test/unit/modules/levels/level-validator.spec.ts`, `test/e2e/level-admin.spec.ts` |
| E-HF-7 | `02-RN-HEXA-FIT.md` de `hexablock-app` | Solo la parte estructural (RN-HF-14 h): con A sin giro la solución de referencia la pone girada → `rn-hf-14-h`; con B sin giro el nivel pasa. Rotar en la partida y buscar otra solución los prueba la app (HF-08) | `test/unit/modules/levels/fit-level-rules.spec.ts` |
| E-ECO-1 a 5 | `02-RN-ECONOMIA.md` | Miel ganada, saldo, dos teléfonos, repetir y mejorar, logro. **Mismos datos que en la app**, con la configuración real (`prisma/seed/economy/economy.json`); E-ECO-2 también contra `docs/contracts/examples/E-ECO-2.wallet.json` | `test/unit/modules/wallet/reward-policy.spec.ts` (E-ECO-1, 4, 5), `test/unit/modules/wallet/wallet.spec.ts` (E-ECO-2, 3), `get-wallet.use-case.spec.ts` y `record-spends.use-case.spec.ts` (E-ECO-2, 3), `test/e2e/wallet.spec.ts` (E-ECO-2) |
| E-TND-1 a 3 | `02-RN-TIENDA.md` | Cosmético una vez, paquete repetible, precio que no coincide, con el catálogo real (`prisma/seed/shop/catalog.json`); E-TND-3 también contra `E-TND-3.spend-batch.json` y `E-TND-3.spend-result.json` del contrato | `test/unit/modules/wallet/spend-validator.spec.ts`, `record-spends.use-case.spec.ts` (E-TND-1, 3), `test/e2e/wallet.spec.ts` (E-TND-3) |
| Seguridad | `SECURITY-BASELINE.md` §8 | Las 12 pruebas del backend y controles automatizados (verificados por `tools/check-traceability.js`; en `SEC-WEB-06`, `access-log.spec.ts` cubre el middleware HTTP, y `logging.aspect.spec.ts`, `redactor.spec.ts` y `use-case-log.spec.ts`, la redacción de `LoggingAspect` (D-42) y el cuerpo de `/v1/auth/*` sin registrar) | `test/e2e/*.spec.ts`, `test/unit/common/presentation/access-log.spec.ts`, `test/unit/common/logging.aspect.spec.ts`, `test/unit/common/redactor.spec.ts`, `test/unit/ops/ci-workflow.spec.ts`, `test/unit/ops/deploy-config.spec.ts` |

## 4. Chequeos de cobertura

| Chequeo | Resultado |
|---|---|
| Cada punto de §5.2 tiene al menos un RF | ✅ |
| Cada RF tiene al menos una historia | ✅ |
| Cada historia tiene un RF o un RNF | ✅ |
| Cada ejemplo compartido tiene prueba en ambos repos | ✅ Verificado en `hexablock-api` por `tools/check-traceability.js` |
| Decisiones abiertas | Ninguna del backend (D-03 cerrada el 20-11) |
