// Traceability check (ESTRATEGIA-PRUEBAS §6): verifies that every rule example (`E-*`) in
// `docs/requirements/02-RN-*.md` and every automated security control (`SEC-*`) in
// `docs/security/SECURITY-BASELINE.md` appears in a `describe(...)` block under `test/`.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EXAMPLE_ID_RE = /(?<![A-Za-z0-9-])E-[A-Z]+-(?:\d+|[A-Z][A-Z0-9-]*)(?![A-Za-z0-9-])/g;
const SECURITY_ID_RE = /(?<![A-Za-z0-9-])SEC-(?:API|WEB)-\d+(?![A-Za-z0-9-])/g;
const DESCRIBE_CALL_RE = /^[ \t]*describe\s*\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/gm;
const TESTABLE_VERIFICATION_RE = /^(?:unit|e2e|ci)\b/i;

/**
 * Extracts unique `E-*` example IDs from all `02-RN-*.md` files in `docsRequirementsDir`.
 * @param {string} docsRequirementsDir
 * @returns {string[]}
 */
export function collectDocumentedExamples(docsRequirementsDir) {
  if (!existsSync(docsRequirementsDir)) return [];
  const ids = new Set();
  const entries = readdirSync(docsRequirementsDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.startsWith('02-RN-') || !entry.name.endsWith('.md')) {
      continue;
    }
    const content = readFileSync(join(docsRequirementsDir, entry.name), 'utf8');
    for (const match of content.matchAll(EXAMPLE_ID_RE)) {
      ids.add(match[0]);
    }
  }
  return [...ids].sort();
}

/**
 * Extracts `SEC-API-*` and `SEC-WEB-*` IDs whose Verification column starts with Unit, E2E, or CI.
 * @param {string} securityBaselinePath
 * @returns {string[]}
 */
export function collectDocumentedSecurityControls(securityBaselinePath) {
  if (!existsSync(securityBaselinePath)) return [];
  const ids = new Set();
  const lines = readFileSync(securityBaselinePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed.slice(1, trimmed.endsWith('|') ? -1 : undefined).split('|');
    if (cells.length < 5) continue;
    const id = (cells[0] ?? '').trim();
    const verification = (cells[4] ?? '').trim();
    if (/^SEC-(?:API|WEB)-\d+$/.test(id) && TESTABLE_VERIFICATION_RE.test(verification)) {
      ids.add(id);
    }
  }
  return [...ids].sort();
}

/**
 * Recursively collects all `E-*` and `SEC-(API|WEB)-*` IDs present in `describe(...)` titles under `testDir`.
 * @param {string} testDir
 * @returns {Set<string>}
 */
export function collectTestedIds(testDir) {
  const ids = new Set();
  if (!existsSync(testDir)) return ids;

  const stack = [testDir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    const entries = readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith('.spec.ts')) continue;
      const content = readFileSync(fullPath, 'utf8');
      for (const describeMatch of content.matchAll(DESCRIBE_CALL_RE)) {
        const title = describeMatch[2] ?? '';
        for (const idMatch of title.matchAll(EXAMPLE_ID_RE)) {
          ids.add(idMatch[0]);
        }
        for (const idMatch of title.matchAll(SECURITY_ID_RE)) {
          ids.add(idMatch[0]);
        }
      }
    }
  }
  return ids;
}

/**
 * Checks traceability across rule examples, automated security controls, and test `describe` blocks.
 * @param {string} rootDir
 */
export function checkTraceability(rootDir) {
  const documentedExamples = collectDocumentedExamples(join(rootDir, 'docs/requirements'));
  const documentedControls = collectDocumentedSecurityControls(
    join(rootDir, 'docs/security/SECURITY-BASELINE.md'),
  );
  const testedIds = collectTestedIds(join(rootDir, 'test'));

  const missingExamples = documentedExamples.filter((id) => !testedIds.has(id));
  const missingControls = documentedControls.filter((id) => !testedIds.has(id));

  return {
    documentedExamples,
    documentedControls,
    testedIds,
    missingExamples,
    missingControls,
    ok: missingExamples.length === 0 && missingControls.length === 0,
  };
}

function main() {
  const rootDir = resolve(process.argv[2] ?? resolve(import.meta.dirname, '..'));
  const result = checkTraceability(rootDir);

  const coveredExamples = result.documentedExamples.length - result.missingExamples.length;
  const coveredControls = result.documentedControls.length - result.missingControls.length;

  console.log(`Examples: ${coveredExamples}/${result.documentedExamples.length} covered`);
  console.log(`Security controls: ${coveredControls}/${result.documentedControls.length} covered`);

  for (const id of [...result.missingExamples, ...result.missingControls]) {
    console.error(`ERROR: ${id} has no describe block in test/`);
  }

  if (!result.ok) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
