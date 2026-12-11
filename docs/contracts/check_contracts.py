#!/usr/bin/env python3
"""Checks the HexaBlock contract folder (D-23).

Run from anywhere:  python3 -I docs/contracts/check_contracts.py
Needs: jsonschema >= 4.18 and PyYAML.

1. Every JSON Schema is valid (draft 2020-12).
2. Every example validates against its schema; a list of broken variants must fail.
3. Level examples pass the rules a schema cannot express (RN-HF-12 a-g and RN-HF-14 on hex,
   RN-HS-12 and RN-HS-13), and the same levels with modifiers too.
4. E-COM-2: consolidation of device and server gives the expected result, in any order and
   when repeated (RN-COM-83, 84), also when only the changed results are sent (D-49). The
   results without powers ('ranked') are consolidated apart with the same rules (RN-COM-116).
5. E-COM-3: ranks follow RN-COM-102, 103 and 105.
6. Problem examples: `code` equals the last segment of `type` (D-51).
   Wallet examples: balance = earned - spent, spent = the jars of the history, one result per
   entry of the batch in its order (RN-ECO-21, 33).
7. openapi.yaml: every $ref resolves, operationIds are unique, every error response is
   application/problem+json, every externalValue file exists and validates.
"""
import copy
import json
import pathlib
import sys

import yaml
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

HERE = pathlib.Path(__file__).resolve().parent
BASE = "https://hexablock-api.example/contracts/"
failures = []


def fail(msg):
    failures.append(msg)
    print("FAIL", msg)


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


# ---------- 1. schemas ----------
schemas = {}
resources = []
for f in sorted((HERE / "schemas").glob("*.schema.json")):
    s = load(f)
    Draft202012Validator.check_schema(s)
    if s.get("$id") != BASE + "schemas/" + f.name:
        fail(f"{f.name}: $id must be {BASE}schemas/{f.name}")
    schemas[f.name] = s
    resources.append((s["$id"], Resource.from_contents(s)))
openapi = yaml.safe_load((HERE / "openapi.yaml").read_text(encoding="utf-8"))
resources.append((BASE + "openapi.yaml", Resource.from_contents(openapi, default_specification=DRAFT202012)))
registry = Registry().with_resources(resources)


def validator(ref):
    return Draft202012Validator({"$ref": ref}, registry=registry, format_checker=FormatChecker())


V = {
    "level": validator(BASE + "schemas/level.schema.json"),
    "progress": validator(BASE + "schemas/progress.schema.json#/$defs/gameProgress"),
    "progress-update": validator(BASE + "schemas/progress.schema.json#/$defs/progressUpdate"),
    "leaderboard": validator(BASE + "schemas/leaderboard.schema.json"),
    "problem": validator(BASE + "schemas/problem.schema.json"),
    "wallet": validator(BASE + "schemas/wallet.schema.json#/$defs/wallet"),
    "spend-batch": validator(BASE + "schemas/wallet.schema.json#/$defs/spendBatch"),
    "spend-result": validator(BASE + "schemas/wallet.schema.json#/$defs/spendResult"),
}
print(f"schemas: {len(schemas)} valid")

# ---------- 2. examples ----------
examples = {}
for f in sorted((HERE / "examples").glob("*.json")):
    kind = f.name.rsplit(".", 2)[-2]
    if kind not in V:
        fail(f"{f.name}: unknown example kind '{kind}'")
        continue
    doc = load(f)
    examples[f.name] = doc
    errs = list(V[kind].iter_errors(doc))
    for e in errs:
        fail(f"{f.name}: {e.json_path}: {e.message}")
print(f"examples: {len(examples)} checked")


def must_fail(kind, doc, why):
    if V[kind].is_valid(doc):
        fail(f"broken example accepted: {why}")


fit = examples["E-HF-NIVEL.fit-hex-001.level.json"]
sort_any = examples["sort-any-001.level.json"]
x = copy.deepcopy(fit); x["topology"] = "any"; must_fail("level", x, "Fit level with topology any")
x = copy.deepcopy(fit); x["id"] = "sort-hex-001"; must_fail("level", x, "Fit level with a sort- id")
x = copy.deepcopy(fit); x["variant"]["seed"] = 1; must_fail("level", x, "Fit level with a Sort field")
x = copy.deepcopy(fit); x["variant"]["pieces"][0]["shape"] = [[0, 0]] * 7; must_fail("level", x, "piece with 7 cells")
x = copy.deepcopy(fit); del x["name"]["en"]; must_fail("level", x, "name without en")
x = copy.deepcopy(sort_any); x["variant"]["initialStacks"] = [{"cell": [0, 0], "stack": ["red"]}]
must_fail("level", x, "Sort level 'any' with initial stacks (RN-COM-75)")
x = copy.deepcopy(sort_any); x["variant"]["palette"] = ["red", "red", "blue"]; must_fail("level", x, "repeated palette color")
x = copy.deepcopy(sort_any); x["variant"]["figure"] = [[0, 0]]; must_fail("level", x, "Sort level with a Fit field")
x = copy.deepcopy(sort_any); x["variant"]["honeyCells"] = [[0, 0]]; must_fail("level", x, "Sort level 'any' with a honey cell (RN-HS-13)")
x = copy.deepcopy(sort_any); x["variant"]["covered"] = [{"cell": [0, 0], "goals": 1}]; must_fail("level", x, "Sort level 'any' with a covered comb (RN-HS-13)")
sort_hex = examples["sort-hex-007.level.json"]
x = copy.deepcopy(sort_hex); x["variant"]["wasps"] = [{"cell": [2, -2], "goals": 4}]; must_fail("level", x, "wasp with n = 4 (RN-HS-13)")
x = copy.deepcopy(sort_hex); x["variant"]["covered"] = [{"cell": [0, 0]}]; must_fail("level", x, "covered comb without n (RN-HS-13)")
x = copy.deepcopy(fit); x["variant"]["pieces"][0]["spare"] = "yes"; must_fail("level", x, "spare that is not a boolean (RN-HF-14)")
lines = examples["lines.progress.json"]
x = copy.deepcopy(lines); x["sections"]["hex"] = examples["E-COM-2.device.progress.json"]["sections"]["hex"]
must_fail("progress", x, "levels section inside hexa-lines")
x = copy.deepcopy(examples["E-COM-2.device.progress.json"]); x["sections"]["hex"]["levels"]["fit-hex-001"]["stars"] = 4
must_fail("progress", x, "4 stars")
x = copy.deepcopy(examples["E-COM-2.device.progress.json"]); x["sections"]["hex"]["levels"]["fit-hex-001"]["achievedAt"] = "2026-11-10T14:00:00-04:00"
must_fail("progress", x, "instant not in UTC")
x = copy.deepcopy(examples["E-COM-2.device.progress.json"]); x["sections"]["any"] = x["sections"]["hex"]
must_fail("progress", x, "progress section for topology any")
x = copy.deepcopy(examples["validation-failed.problem.json"]); x["code"] = "SQL_ERROR"; must_fail("problem", x, "unknown problem code")
x = copy.deepcopy(examples["validation-failed.problem.json"]); x["stack"] = "at Foo.bar"; must_fail("problem", x, "problem with a stack member")
x = copy.deepcopy(examples["validation-failed.problem.json"]); x["errors"][0]["value"] = "abc"; must_fail("problem", x, "field error repeating the value")
x = copy.deepcopy(examples["E-COM-3.sort-level.leaderboard.json"]); x["entries"][0]["email"] = "caro@example.com"
must_fail("leaderboard", x, "leaderboard entry with email (SEC-API-03)")
x = copy.deepcopy(examples["E-COM-3.sort-level.leaderboard.json"]); x["entries"][0]["displayName"] = " Caro"
must_fail("leaderboard", x, "display name with a leading space (RN-COM-109)")
x = copy.deepcopy(lines); x["sections"]["hex"]["ranked"] = {"levels": {}}
must_fail("progress", x, "record section with ranked levels (RN-COM-116)")
x = copy.deepcopy(examples["ranked.progress-update.json"]); x["sections"]["hex"]["ranked"] = {}
must_fail("progress-update", x, "ranked of a levels section without 'levels'")
x = copy.deepcopy(examples["ranked.progress-update.json"]); x["sections"]["hex"]["ranked"]["levels"]["fit-hex-002"]["stars"] = 4
must_fail("progress-update", x, "ranked attempt with 4 stars")

# ---------- 3. rules a schema cannot express ----------
HEX_DIRS = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]


def hex_rotations(cells):
    out, cur = [], [tuple(c) for c in cells]
    for _ in range(6):
        out.append(cur)
        cur = [(-r, q + r) for q, r in cur]  # 60 degrees (RN-HEX)
    return out


def normalized(cells):
    mq = min(c[0] for c in cells); mr = min(c[1] for c in cells)
    return sorted((q - mq, r - mr) for q, r in cells)


def connected(cells):
    cells = set(map(tuple, cells)); start = next(iter(cells)); seen = {start}; todo = [start]
    while todo:
        q, r = todo.pop()
        for dq, dr in HEX_DIRS:
            n = (q + dq, r + dr)
            if n in cells and n not in seen:
                seen.add(n); todo.append(n)
    return seen == cells


def check_fit_hex(level):
    v = level["variant"]; fig = set(map(tuple, v["figure"])); errs = []
    pieces = {p["id"]: p for p in v["pieces"]}
    if sum(len(p["shape"]) for p in v["pieces"]) != len(fig): errs.append("a")
    if not all(connected(p["shape"]) for p in v["pieces"]): errs.append("b")
    if len(pieces) != len(v["pieces"]): errs.append("c")
    used = [tuple(c) for cells in v["solution"].values() for c in cells]
    if set(v["solution"]) != set(pieces) or not set(used) <= fig or len(used) != len(set(used)) or set(used) != fig: errs.append("d")
    if any(len(v["solution"][pid]) != len(p["shape"]) for pid, p in pieces.items() if pid in v["solution"]): errs.append("e")
    for pid, p in pieces.items():
        if pid in v["solution"] and normalized(v["solution"][pid]) not in [normalized(o) for o in hex_rotations(p["shape"])]:
            errs.append("f")
    if v["starThresholds"]["moves"] < len(pieces) or v["starThresholds"]["timeMs"] <= 0: errs.append("g")
    return errs + check_fit_modifiers(v)


def check_fit_modifiers(v):
    """RN-HF-14 on top of RN-HF-12: a spare piece has no cells in the solution and does not count in (a) and (d)."""
    placed = [p for p in v["pieces"] if not p.get("spare")]
    errs = []
    if any(p.get("anchored") and p.get("spare") for p in v["pieces"]): errs.append("anchored-spare")
    if any(p["id"] in v["solution"] for p in v["pieces"] if p.get("spare")): errs.append("spare-in-solution")
    for p in placed:
        cells = v["solution"].get(p["id"])
        if p.get("noRotate") and cells and normalized(cells) != normalized(p["shape"]): errs.append("h")
    if not any(not p.get("anchored") and not p.get("spare") for p in v["pieces"]): errs.append("i")
    return errs


def check_fit_hex_with_spares(level):
    """RN-HF-14: (a) to (g) of RN-HF-12 on the pieces that go in the figure, plus the modifiers."""
    x = copy.deepcopy(level)
    x["variant"]["pieces"] = [p for p in x["variant"]["pieces"] if not p.get("spare")]
    errs = check_fit_hex(x)
    if level["variant"]["starThresholds"]["moves"] < len(level["variant"]["pieces"]) and "g" not in errs:
        errs.append("g")  # RN-HF-63 counts every piece, also the spare ones
    return errs + check_fit_modifiers(level["variant"])


def hex_board(radius):
    return {(q, r) for q in range(-radius, radius + 1) for r in range(-radius, radius + 1) if max(abs(q), abs(r), abs(-q - r)) <= radius}


def check_sort(level):
    v = level["variant"]; g = v["generation"]; errs = []
    if g["minHeight"] > g["maxHeight"]: errs.append("generation")
    if level["topology"] == "hex":
        board = set(map(tuple, v.get("board", []))) or hex_board(2)  # RN-TOP-11
        stacks = v.get("initialStacks", [])
        if not all(tuple(s["cell"]) in board for s in stacks): errs.append("cell-outside-board")
        if len({tuple(s["cell"]) for s in stacks}) != len(stacks): errs.append("repeated-cell")
        if len(stacks) >= len(board): errs.append("no-empty-cell")
        for s in stacks:
            if not set(s["stack"]) <= set(v["palette"]): errs.append("color-not-in-palette")
            top = s["stack"][-1]; n = 0
            for c in reversed(s["stack"]):
                if c != top: break
                n += 1
            if n >= 10: errs.append("top-block-10")
        errs += check_sort_modifiers(v, board, {tuple(s["cell"]) for s in stacks})
    return errs


def check_sort_modifiers(v, board, stacks):
    """RN-HS-13: on the board, one modifier per cell, a wasp on a stack, honey and combs on cells without one."""
    wasps = [tuple(w["cell"]) for w in v.get("wasps", [])]
    honey = [tuple(c) for c in v.get("honeyCells", [])]
    combs = [tuple(c["cell"]) for c in v.get("covered", [])]
    cells = wasps + honey + combs; errs = []
    if not set(cells) <= board: errs.append("modifier-outside-board")
    if len(set(cells)) != len(cells): errs.append("repeated-modifier-cell")
    if not set(wasps) <= stacks: errs.append("wasp-without-stack")
    if set(honey + combs) & stacks: errs.append("honey-or-comb-on-stack")
    if board - stacks and not (board - stacks - set(combs)): errs.append("no-empty-cell-without-combs")
    return errs


if check_fit_hex(fit): fail(f"E-HF-NIVEL breaks RN-HF-12 {check_fit_hex(fit)}")
x = copy.deepcopy(fit); x["variant"]["pieces"][1]["shape"].append([1, 1])
if "a" not in check_fit_hex(x): fail("E-HF-NIVEL with B of 4 cells must fail (a)")
x = copy.deepcopy(fit); x["variant"]["solution"]["A"][0] = [3, 0]
if "d" not in check_fit_hex(x): fail("E-HF-NIVEL with (3,0) in A must fail (d)")
x = copy.deepcopy(fit); x["variant"]["figure"] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, -1]]
x["variant"]["solution"]["A"] = [[0, 0], [1, 0], [2, 0]]; x["variant"]["solution"]["B"] = [[0, 1], [1, 1], [2, -1]]
r = check_fit_hex(x)
if "f" not in r: fail("E-HF-NIVEL with A as a straight line must fail (f)")
for name in ("sort-hex-007.level.json", "sort-any-001.level.json"):
    if check_sort(examples[name]): fail(f"{name} breaks RN-HS-12 {check_sort(examples[name])}")

# RN-HF-14 and RN-HS-13: the same levels with modifiers (E-HF-7 for the piece without rotation)
x = copy.deepcopy(fit); x["variant"]["pieces"][1]["noRotate"] = True
if check_fit_hex_with_spares(x): fail(f"E-HF-7: E-HF-NIVEL with B without rotation must pass {check_fit_hex_with_spares(x)}")
x = copy.deepcopy(fit); x["variant"]["pieces"][0]["noRotate"] = True
if "h" not in check_fit_hex_with_spares(x): fail("E-HF-7: E-HF-NIVEL with A without rotation must fail (h)")
x = copy.deepcopy(fit); x["variant"]["pieces"].append({"id": "C", "color": "pink", "shape": [[0, 0]], "spare": True})
x["variant"]["starThresholds"]["moves"] = 3
if check_fit_hex_with_spares(x): fail(f"E-HF-NIVEL with a spare piece must pass {check_fit_hex_with_spares(x)}")
x["variant"]["solution"]["C"] = [[0, 0]]
if "spare-in-solution" not in check_fit_hex_with_spares(x): fail("a spare piece with cells in the solution must fail (RN-HF-14)")
x = copy.deepcopy(fit); x["variant"]["pieces"][0]["anchored"] = True
if check_fit_hex_with_spares(x): fail(f"E-HF-NIVEL with A anchored must pass {check_fit_hex_with_spares(x)}")
x["variant"]["pieces"][1]["anchored"] = True
if "i" not in check_fit_hex_with_spares(x): fail("E-HF-NIVEL with every piece anchored must fail (i)")
x = copy.deepcopy(sort_hex)
x["variant"]["wasps"] = [{"cell": [2, -2], "goals": 2}]
x["variant"]["honeyCells"] = [[0, 0]]
x["variant"]["covered"] = [{"cell": [1, 0], "goals": 1}]
if not V["level"].is_valid(x) or check_sort(x): fail(f"sort-hex-007 with a wasp, a honey cell and a comb must pass {check_sort(x)}")
x["variant"]["wasps"][0]["cell"] = [0, 1]
if "wasp-without-stack" not in check_sort(x): fail("a wasp on an empty cell must fail (RN-HS-13)")
x = copy.deepcopy(sort_hex); x["variant"]["covered"] = [{"cell": c, "goals": 1} for c in sorted(hex_board(2) - {(2, -2), (-1, -1)})]
if "no-empty-cell-without-combs" not in check_sort(x): fail("combs on every empty cell must fail (RN-HS-13)")
print("level rules: checked")

# ---------- 4. consolidation (RN-COM-83, 84; D-49) ----------
def better(game_id, a, b):
    if game_id == "hexa-fit":
        key = lambda t: (-t["stars"], t["timeMs"], t["moves"], t["achievedAt"])
    elif game_id == "hexa-sort":
        key = lambda t: (t["moves"], -t["score"], t["achievedAt"])
    else:
        key = lambda t: (-t["score"], t["achievedAt"])
    return a if key(a) <= key(b) else b


def merge_levels(gid, a, b):
    levels = {}
    for lid in sorted(set(a) | set(b)):
        la, lb = a.get(lid), b.get(lid)
        levels[lid] = la if lb is None else lb if la is None else better(gid, la, lb)
    return levels


def ranked_of(section):
    # Without 'ranked', the results of the section are also the ones without powers (RN-COM-116)
    if "ranked" in section:
        return section["ranked"]
    return {"best": section["best"]} if section["kind"] == "highScore" else {"levels": section["levels"]}


def canonical(section):
    # 'ranked' is left out when it says the same as the results
    out = {k: v for k, v in section.items() if k != "ranked"}
    if ranked_of(section) != ranked_of(out):
        out["ranked"] = section["ranked"]
    return copy.deepcopy(out)


def consolidate(a, b):
    assert a["gameId"] == b["gameId"]
    gid = a["gameId"]; out = {"gameId": gid, "sections": {}}
    for topo in sorted(set(a["sections"]) | set(b["sections"])):
        sa, sb = a["sections"].get(topo), b["sections"].get(topo)
        if sa is None or sb is None:
            out["sections"][topo] = canonical(sa or sb); continue
        ra, rb = ranked_of(sa), ranked_of(sb)
        if sa["kind"] == "highScore":
            section = {"kind": "highScore", "best": better(gid, sa["best"], sb["best"])}
            bests = [r["best"] for r in (ra, rb) if "best" in r]
            ranked = {"best": better(gid, *bests)} if len(bests) == 2 else {"best": bests[0]} if bests else {}
        else:
            section = {"kind": "levels", "levels": merge_levels(gid, sa["levels"], sb["levels"])}
            ranked = {"levels": merge_levels(gid, ra["levels"], rb["levels"])}
        out["sections"][topo] = canonical({**section, "ranked": ranked})
    return out


dev = examples["E-COM-2.device.progress.json"]; srv = examples["E-COM-2.server.progress.json"]
exp = examples["E-COM-2.consolidated.progress.json"]
if consolidate(dev, srv) != exp: fail("E-COM-2: device + server != consolidated")
if consolidate(srv, dev) != exp: fail("E-COM-2: order changes the result")
if consolidate(exp, dev) != exp or consolidate(exp, exp) != exp: fail("E-COM-2: repeating changes the result")
partial = {"gameId": "hexa-fit", "sections": examples["sync.progress-update.json"]["sections"]}
if consolidate(consolidate(srv, partial), dev) != exp: fail("D-49: sending only the changed level loses progress")
print("consolidation: E-COM-2 ok (commutative, idempotent, partial sync)")

# Results without powers (RN-COM-116): consolidated apart, with the same rules
with_powers = {"gameId": "hexa-fit", "sections": examples["ranked.progress-update.json"]["sections"]}
got = consolidate(exp, with_powers)
hexs = got["sections"]["hex"]
if hexs["levels"]["fit-hex-002"]["timeMs"] != 25000 or hexs["levels"]["fit-hex-003"]["stars"] != 3:
    fail("RN-COM-116: a result with powers must still improve the progress")
if hexs.get("ranked") != {"levels": exp["sections"]["hex"]["levels"]}:
    fail("RN-COM-116: a result with powers changed the results without powers")
if consolidate(with_powers, exp) != got or consolidate(got, with_powers) != got or consolidate(got, exp) != got:
    fail("RN-COM-116: the results without powers depend on the order or the repetition")
record = consolidate(lines, examples["lines-ranked.progress.json"])
if record["sections"]["hex"] != {"kind": "highScore", "best": {"score": 9000, "achievedAt": "2026-11-14T18:00:00Z"},
                                 "ranked": {"best": {"score": 7500, "achievedAt": "2026-11-12T18:30:00Z"}}}:
    fail("RN-COM-116: the record without powers must stay 7500 when 9000 used powers")
if "ranked" in record["sections"]["square"]:
    fail("RN-COM-116: 'ranked' must be left out when it equals the record")
print("consolidation: results without powers ok (RN-COM-116)")

# ---------- 5. ranking order (RN-COM-102, 103, 105) ----------
for name, gid in (("E-COM-3.fit-level.leaderboard.json", "hexa-fit"), ("E-COM-3.sort-level.leaderboard.json", "hexa-sort")):
    page = examples[name]
    if gid == "hexa-fit":
        key = lambda e: (-e["stars"], e["timeMs"], e["moves"])
    else:
        key = lambda e: (e["moves"], -e["score"])
    ordered = sorted(page["entries"], key=key)
    if [e["rank"] for e in ordered] != list(range(1, len(ordered) + 1)) or ordered != page["entries"]:
        fail(f"{name}: ranks do not follow the variant criterion")
    if page["me"] is not None and page["me"] not in page["entries"] and page["total"] <= page["limit"]:
        fail(f"{name}: 'me' is not in the full page")
print("ranking: E-COM-3 ok")

# ---------- 6. problems ----------
for name, doc in examples.items():
    if name.endswith(".problem.json") and doc["type"].rsplit("/", 1)[-1] != doc["code"]:
        fail(f"{name}: code differs from the end of type")

# ---------- 6b. wallet ----------
def check_wallet(name, w):
    if w["balance"] != w["earned"] - w["spent"]:
        fail(f"{name}: balance is not earned - spent (RN-ECO-21)")
    if w["spent"] != sum(e["jars"] for e in w["history"]):
        fail(f"{name}: spent is not the jars of the history (RN-ECO-21)")
    if len({e["id"] for e in w["history"]}) != len(w["history"]):
        fail(f"{name}: the history repeats an id (RN-ECO-30)")


for name, doc in examples.items():
    if name.endswith(".wallet.json"):
        check_wallet(name, doc)
    if name.endswith(".spend-result.json"):
        check_wallet(name, doc["wallet"])
        batch = examples.get(name.replace(".spend-result.json", ".spend-batch.json"))
        if batch is None or [r["id"] for r in doc["results"]] != [e["id"] for e in batch["entries"]]:
            fail(f"{name}: results do not follow the entries of its batch (RN-ECO-33)")
x = copy.deepcopy(examples["E-TND-3.spend-batch.json"]); x["entries"][0]["id"] = "a1"; must_fail("spend-batch", x, "an id that is not a UUID")
x = copy.deepcopy(examples["E-TND-3.spend-batch.json"]); x["entries"][0]["earned"] = 500; must_fail("spend-batch", x, "a phone that sends earned honey (RN-ECO-31)")
x = copy.deepcopy(examples["E-TND-3.spend-result.json"]); del x["results"][0]["reason"]; must_fail("spend-result", x, "a rejection without its reason")
x = copy.deepcopy(examples["E-TND-3.spend-result.json"]); x["results"][0]["reason"] = "too-expensive"; must_fail("spend-result", x, "an unknown reason")
print("wallet: examples ok")

# ---------- 7. openapi ----------
def walk(node, path="#"):
    if isinstance(node, dict):
        for k, v in node.items():
            yield path, k, v
            yield from walk(v, f"{path}/{k}")
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk(v, f"{path}/{i}")


def abs_ref(ref):
    return BASE + ref[2:] if ref.startswith("./") else BASE + "openapi.yaml" + ref


def check_external(ex, schema, where):
    f = (HERE / ex["externalValue"]).resolve()
    if not f.exists():
        fail(f"{where}: example {ex['externalValue']} not found")
        return
    sv = Draft202012Validator({"$ref": abs_ref(schema["$ref"])}, registry=registry, format_checker=FormatChecker())
    for e in sv.iter_errors(load(f)):
        fail(f"{where}: {f.name}: {e.message}")


if not str(openapi.get("openapi", "")).startswith("3.1"):
    fail("openapi version must be 3.1.x")
refs = 0
for path, k, v in walk(openapi):
    if k == "$ref":
        refs += 1
        try:
            registry.resolver(BASE + "openapi.yaml").lookup(abs_ref(v))
        except Exception as e:  # noqa: BLE001
            fail(f"openapi {path}: $ref {v} does not resolve ({e.__class__.__name__})")
op_ids = []
methods = {"get", "put", "post", "delete", "patch"}
for route, item in openapi["paths"].items():
    if route != "/health" and not route.startswith("/v1/"):
        fail(f"{route}: missing /v1 prefix (D-46)")
    for m, op in item.items():
        if m not in methods:
            continue
        op_ids.append(op["operationId"])
        for code, resp in op["responses"].items():
            if "$ref" in resp:
                resp = registry.resolver(BASE + "openapi.yaml").lookup(abs_ref(resp["$ref"])).contents
            if code[0] in "45":
                if list(resp.get("content", {})) != ["application/problem+json"]:
                    fail(f"{m.upper()} {route} {code}: error must be application/problem+json only")
                if code == "401" and "WWW-Authenticate" not in resp.get("headers", {}):
                    fail(f"{m.upper()} {route} 401: missing WWW-Authenticate")
                if code == "429" and "Retry-After" not in resp.get("headers", {}):
                    fail(f"{m.upper()} {route} 429: missing Retry-After")
            for media in resp.get("content", {}).values():
                for ex in media.get("examples", {}).values():
                    check_external(ex, media["schema"], f"{m.upper()} {route} {code}")
        body = op.get("requestBody", {}).get("content", {}).get("application/json", {})
        for ex in body.get("examples", {}).values():
            check_external(ex, body["schema"], f"{m.upper()} {route} body")
if len(op_ids) != len(set(op_ids)):
    fail("duplicated operationId")
for name, s in openapi["components"]["schemas"].items():
    Draft202012Validator.check_schema(s)
reg = Draft202012Validator({"$ref": BASE + "openapi.yaml#/components/schemas/RegisterRequest"}, registry=registry, format_checker=FormatChecker())
if not reg.is_valid({"email": "ana@example.com", "password": "mi gato juega hexa", "displayName": "Ana"}):
    fail("RegisterRequest rejects a valid passphrase")
if reg.is_valid({"email": "ana@example.com", "password": "short", "displayName": "Ana"}):
    fail("RegisterRequest accepts a short password")
if reg.is_valid({"email": "ana@example.com", "password": "mi gato juega hexa", "displayName": "Ana", "role": "admin"}):
    fail("RegisterRequest accepts 'role' (SEC-API-03)")
print(f"openapi: {len(openapi['paths'])} paths, {len(op_ids)} operations, {refs} refs")

print("OK" if not failures else f"{len(failures)} FAILURES")
sys.exit(1 if failures else 0)
