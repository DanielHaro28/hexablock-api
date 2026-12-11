# Contracts

Single source of the contract between `hexablock-app` and `hexablock-api` (D-23). The app keeps a **byte-identical copy** of this folder in `hexablock-app/docs/contracts/`, and its CI fails if the copy differs. Change the contract here first, in its own PR, and then copy it to the app in a PR with the same title.

| File | What it defines | Rules |
|---|---|---|
| `openapi.yaml` | Every route, parameter, body, response and error (OpenAPI 3.1). Swagger in `/docs` is generated from it (TEC-05) | D-44, D-46, D-48, D-51, D-52 |
| `schemas/common.schema.json` | Shared types: `gameId`, topology, cell, level id, colors, instants, display name | D-46, D-47, RN-COM-109 |
| `schemas/level.schema.json` | A level: common part + `variant` section that changes with `gameId` (Fit, Sort), with the modifiers each level declares | RN-COM-70 to 77, RN-HF-11, RN-HF-14, RN-HS-11, RN-HS-13, D-47, D-270 |
| `schemas/progress.schema.json` | Progress per user and `gameId`, one section per topology, two shapes (`highScore`, `levels`); each section may carry `ranked`, its results without powers (left out when they are the same as the results, which is also how an app without powers reads) | D-27, D-45, D-49, D-265, RN-COM-80 to 90, 116 |
| `schemas/leaderboard.schema.json` | One page of a ranking | RN-COM-100 to 107 |
| `schemas/wallet.schema.json` | The honey wallet of an account: spend entries, the wallet (earned, spent, balance, inventory, history), a batch of spends and its per-entry outcomes | RN-ECO-20 to 22, 30 to 34, RN-TND-03, 12, D-263 |
| `schemas/problem.schema.json` | Error responses (Problem Details, RFC 9457) | D-51 |
| `examples/` | Shared examples. Both repos test their mappers and use cases with them | E-HF-NIVEL, E-COM-2, E-COM-3, E-ECO-2, E-TND-3; `sort-any-001` and `sort-hex-007` are copies of the real levels in `hexablock-app/app/assets/levels/`; `ranked.progress-update.json` and `lines-ranked.progress.json` show the results without powers (RN-COM-116) |
| `check_contracts.py` | Checks all of the above (see below) | — |

## Checking the contract

```bash
python3 -I docs/contracts/check_contracts.py   # needs jsonschema >= 4.18 and PyYAML
```

The script checks that:
1. every schema is valid JSON Schema 2020-12;
2. every example validates, and a list of broken variants is rejected (wrong section for the `gameId`, `any` with initial stacks or modifiers, a wasp with n = 4, a 4-star result, an instant outside UTC, an email in the ranking, a problem with a `stack` member…);
3. the level examples pass the rules a schema cannot express (RN-HF-12 a–g on hexagons, RN-HS-12), and so do copies of them with modifiers (RN-HF-14 with E-HF-7, RN-HS-13), while broken copies fail;
4. E-COM-2 consolidates to the expected result in any order, when repeated and when only the changed level is sent (RN-COM-83, 84; D-49), and the results without powers are consolidated apart with the same rules (RN-COM-116);
5. E-COM-3 ranks follow RN-COM-102, 103 and 105;
6. in every problem example, `code` equals the end of `type`; in every wallet example, `balance` = `earned` − `spent` and `spent` adds up the jars of `history`, and a spend result has one outcome per entry of its batch, in order (RN-ECO-21, 33);
7. in `openapi.yaml`, every `$ref` resolves, every route except `/health` starts with `/v1`, every error is `application/problem+json`, every 401 has `WWW-Authenticate`, every 429 has `Retry-After`, and every example file validates.

A real OpenAPI linter (Redocly or Spectral) runs in the API's CI once the project is scaffolded.

## Naming

- Example files: `<name>.<kind>.json`, where `<kind>` is `level`, `progress`, `progress-update`, `leaderboard`, `problem`, `wallet`, `spend-batch` or `spend-result`.
- `https://hexablock-api.example` is a reserved example domain (RFC 2606). It is replaced by the real domain of the API when it exists; the app does not depend on it, because it reads `code`, not `type`.
