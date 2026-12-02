import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from '@jest/globals';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');
const SCRIPT_PATH = resolve(REPO_ROOT, 'tools/check-traceability.js');

interface ExecFailure {
  status: number | null;
  stdout?: string;
  stderr?: string;
}

function runTraceability(rootDir: string): { exitCode: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, [SCRIPT_PATH, rootDir], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { exitCode: 0, stdout, stderr: '' };
  } catch (error) {
    const failure = error as ExecFailure;
    return {
      exitCode: failure.status ?? 1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

function createFixtureRoot(options: {
  rulesMarkdown: string;
  securityMarkdown: string;
  specFiles: Readonly<Record<string, string>>;
}): string {
  const dir = mkdtempSync(join(tmpdir(), 'hexablock-traceability-'));
  mkdirSync(join(dir, 'docs/requirements'), { recursive: true });
  mkdirSync(join(dir, 'docs/security'), { recursive: true });
  mkdirSync(join(dir, 'test/unit'), { recursive: true });

  writeFileSync(join(dir, 'docs/requirements/02-RN-TEST.md'), options.rulesMarkdown, 'utf8');
  writeFileSync(join(dir, 'docs/security/SECURITY-BASELINE.md'), options.securityMarkdown, 'utf8');
  for (const [relativePath, content] of Object.entries(options.specFiles)) {
    const fullPath = join(dir, 'test', relativePath);
    mkdirSync(resolve(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
  }
  return dir;
}

describe('ESTRATEGIA-PRUEBAS §6 · tools/check-traceability.js', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('should_pass_when_all_documented_examples_and_testable_security_controls_have_describes', () => {
    // Arrange
    const fixture = createFixtureRoot({
      rulesMarkdown: 'See **E-COM-2** and **E-HF-NIVEL** in the rules.',
      securityMarkdown: [
        '| ID | Risk | Control | Priority | Verification |',
        '|---|---|---|---|---|',
        '| SEC-API-01 | BOLA | JWT user | Must | E2E: checks caller |',
        '| SEC-WEB-02 | Supply chain | Audit | Must | CI: npm audit fails |',
      ].join('\n'),
      specFiles: {
        'unit/example.spec.ts': [
          "describe('E-COM-2 · consolidation', () => {});",
          "describe('E-HF-NIVEL · level rules', () => {});",
          "describe('SEC-API-01 · caller only', () => {});",
          "describe('SEC-WEB-02 · dependency audit', () => {});",
        ].join('\n'),
      },
    });
    tempDirs.push(fixture);

    // Act
    const result = runTraceability(fixture);

    // Assert
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Examples: 2/2 covered');
    expect(result.stdout).toContain('Security controls: 2/2 covered');
  });

  it('should_fail_when_a_documented_example_has_no_describe_in_tests', () => {
    // Arrange
    const fixture = createFixtureRoot({
      rulesMarkdown: 'Examples E-COM-2 and E-COM-3.',
      securityMarkdown: '',
      specFiles: {
        'unit/example.spec.ts': "describe('E-COM-2 · consolidation', () => {});",
      },
    });
    tempDirs.push(fixture);

    // Act
    const result = runTraceability(fixture);

    // Assert
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('E-COM-3');
  });

  it('should_fail_when_a_testable_security_control_has_no_describe_in_tests', () => {
    // Arrange
    const fixture = createFixtureRoot({
      rulesMarkdown: '',
      securityMarkdown: [
        '| ID | Risk | Control | Priority | Verification |',
        '|---|---|---|---|---|',
        '| SEC-API-08 | Misconfig | Problem details | Must | E2E: no stack |',
        '| SEC-WEB-06 | Logging | Redaction | Must | Unit: redact secrets |',
      ].join('\n'),
      specFiles: {
        'unit/sec.spec.ts': "describe('SEC-API-08 · problem details', () => {});",
      },
    });
    tempDirs.push(fixture);

    // Act
    const result = runTraceability(fixture);

    // Assert
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('SEC-WEB-06');
  });

  it('should_ignore_non_automated_security_controls_such_as_pr_review_or_github_settings', () => {
    // Arrange
    const fixture = createFixtureRoot({
      rulesMarkdown: '',
      securityMarkdown: [
        '| ID | Risk | Control | Priority | Verification |',
        '|---|---|---|---|---|',
        '| SEC-API-07 | SSRF | No outbound URLs | Must | Revisión en PR |',
        '| SEC-WEB-04 | Secrets | TLS + argon2 | Must | Secret scanning activo |',
        '| SEC-WEB-08 | Backup | pg_dump | Should | Script de respaldo |',
      ].join('\n'),
      specFiles: {},
    });
    tempDirs.push(fixture);

    // Act
    const result = runTraceability(fixture);

    // Assert
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Security controls: 0/0 covered');
  });

  it('should_pass_on_the_real_repository_when_checked_end_to_end', () => {
    // Act
    const result = runTraceability(REPO_ROOT);

    // Assert
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe('');
  });
});
