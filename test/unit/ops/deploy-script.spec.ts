import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from '@jest/globals';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');
const SCRIPT_PATH = resolve(REPO_ROOT, 'ops/deploy.sh');
const VALID_TAG = 'sha-0123456789abcdef0123456789abcdef01234567';

interface ExecFailure {
  status: number | null;
  stderr: string;
}

function runDeployScript(
  args: readonly string[] = [],
  sshOriginalCommand?: string,
): { exitCode: number; stderr: string } {
  const env: Record<string, string> = {
    PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
  };
  if (sshOriginalCommand !== undefined) {
    env.SSH_ORIGINAL_COMMAND = sshOriginalCommand;
  }

  try {
    execFileSync('/usr/bin/bash', [SCRIPT_PATH, ...args], {
      cwd: REPO_ROOT,
      env,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { exitCode: 0, stderr: '' };
  } catch (error) {
    const failure = error as ExecFailure;
    return {
      exitCode: failure.status ?? 1,
      stderr: failure.stderr ?? '',
    };
  }
}

function createFakeDocker(dir: string, inspectOutput: string): { bin: string; logFile: string } {
  const bin = join(dir, 'docker');
  const logFile = join(dir, 'docker.log');
  writeFileSync(logFile, '', 'utf8');
  writeFileSync(
    bin,
    `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "${logFile}"
if [[ "$*" == *" ps -q api"* ]]; then
  printf 'api-container-123\\n'
  exit 0
fi
if [[ "$1" == "inspect" ]]; then
  printf '%s\\n' "${inspectOutput}"
  exit 0
fi
exit 0
`,
    'utf8',
  );
  chmodSync(bin, 0o755);
  return { bin, logFile };
}

describe('SEC-WEB-01 · ops/deploy.sh (D-121)', () => {
  const tempDirs: string[] = [];

  function makeTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'hexablock-deploy-test-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('should_exit_non_zero_when_ssh_original_command_is_empty', () => {
    // Arrange
    const sshOriginalCommand = '';

    // Act
    const result = runDeployScript([], sshOriginalCommand);

    // Assert
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).not.toBe('');
  });

  it('should_exit_non_zero_when_tag_is_latest_or_not_a_40_hex_sha', () => {
    // Arrange
    const invalidTags = [
      'latest',
      'main',
      'sha-1234',
      'sha-zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
    ];

    for (const tag of invalidTags) {
      // Act
      const result = runDeployScript([], tag);

      // Assert
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).not.toContain(tag);
    }
  });

  it('should_exit_non_zero_when_tag_contains_uppercase_hex_characters', () => {
    // Arrange
    const uppercaseTag = 'sha-0123456789ABCDEF0123456789abcdef01234567';

    // Act
    const result = runDeployScript([], uppercaseTag);

    // Assert
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).not.toContain(uppercaseTag);
  });

  it('should_exit_non_zero_when_tag_contains_shell_metacharacters', () => {
    // Arrange
    const payloads = [`${VALID_TAG}; id`, `${VALID_TAG} && uname`, `$(id)`, `${VALID_TAG}\n`];

    for (const payload of payloads) {
      // Act
      const result = runDeployScript([], payload);

      // Assert
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).not.toContain(payload.trim());
    }
  });

  it('should_exit_non_zero_when_cli_arguments_are_passed', () => {
    // Arrange
    const args = ['--help'];

    // Act
    const result = runDeployScript(args, VALID_TAG);

    // Assert
    expect(result.exitCode).not.toBe(0);
  });

  it('should_print_script_sha256_write_image_tag_pull_up_and_prune_when_tag_is_valid_and_api_becomes_healthy', () => {
    // Arrange
    const workDir = makeTempDir();
    const deployDir = join(workDir, 'opt-hexablock');
    const binDir = join(workDir, 'bin');
    execFileSync('/bin/mkdir', ['-p', deployDir, binDir]);
    writeFileSync(join(deployDir, 'docker-compose.yml'), 'services: {}\n', 'utf8');
    writeFileSync(join(deployDir, '.env'), 'POSTGRES_USER=u\n', 'utf8');
    const { bin: fakeDocker, logFile } = createFakeDocker(binDir, 'running|healthy');

    // Act
    const stdout = execFileSync(
      '/usr/bin/bash',
      [
        '-c',
        'set -euo pipefail; source "$1"; deploy_release "$2" "$3" "$4" "$5" "$6" "$7" "$8"',
        '_',
        SCRIPT_PATH,
        VALID_TAG,
        deployDir,
        fakeDocker,
        '/usr/bin/sha256sum',
        SCRIPT_PATH,
        '5',
        '0',
      ],
      { encoding: 'utf8', stdio: 'pipe' },
    );

    // Assert
    expect(stdout).toMatch(/^[0-9a-f]{64}\s+/m);
    expect(readFileSync(join(deployDir, '.image-tag'), 'utf8')).toBe(
      `API_IMAGE_TAG=${VALID_TAG}\n`,
    );
    const commands = readFileSync(logFile, 'utf8').trim().split('\n');
    expect(commands.some((line) => line.includes('pull api'))).toBe(true);
    expect(commands.some((line) => line.includes('up -d --no-build --remove-orphans'))).toBe(true);
    expect(commands.some((line) => line.startsWith('inspect '))).toBe(true);
    expect(commands).toContain('image prune -f');
    expect(commands.some((line) => line.includes('system prune'))).toBe(false);
  });

  it('should_fail_when_api_container_becomes_unhealthy', () => {
    // Arrange
    const workDir = makeTempDir();
    const deployDir = join(workDir, 'opt-hexablock');
    const binDir = join(workDir, 'bin');
    execFileSync('/bin/mkdir', ['-p', deployDir, binDir]);
    writeFileSync(join(deployDir, 'docker-compose.yml'), 'services: {}\n', 'utf8');
    writeFileSync(join(deployDir, '.env'), 'POSTGRES_USER=u\n', 'utf8');
    const { bin: fakeDocker } = createFakeDocker(binDir, 'running|unhealthy');

    // Act
    let exitCode = 0;
    try {
      execFileSync(
        '/usr/bin/bash',
        [
          '-c',
          'set -euo pipefail; source "$1"; deploy_release "$2" "$3" "$4" "$5" "$6" "$7" "$8"',
          '_',
          SCRIPT_PATH,
          VALID_TAG,
          deployDir,
          fakeDocker,
          '/usr/bin/sha256sum',
          SCRIPT_PATH,
          '5',
          '0',
        ],
        { encoding: 'utf8', stdio: 'pipe' },
      );
    } catch (error) {
      exitCode = (error as ExecFailure).status ?? 1;
    }

    // Assert
    expect(exitCode).not.toBe(0);
  });

  it('should_fail_when_required_compose_or_env_file_is_missing', () => {
    // Arrange
    const workDir = makeTempDir();
    const deployDir = join(workDir, 'opt-hexablock');
    const binDir = join(workDir, 'bin');
    execFileSync('/bin/mkdir', ['-p', deployDir, binDir]);
    writeFileSync(join(deployDir, 'docker-compose.yml'), 'services: {}\n', 'utf8');
    const { bin: fakeDocker } = createFakeDocker(binDir, 'running|healthy');

    // Act
    let exitCode = 0;
    try {
      execFileSync(
        '/usr/bin/bash',
        [
          '-c',
          'set -euo pipefail; source "$1"; deploy_release "$2" "$3" "$4" "$5" "$6" "$7" "$8"',
          '_',
          SCRIPT_PATH,
          VALID_TAG,
          deployDir,
          fakeDocker,
          '/usr/bin/sha256sum',
          SCRIPT_PATH,
          '5',
          '0',
        ],
        { encoding: 'utf8', stdio: 'pipe' },
      );
    } catch (error) {
      exitCode = (error as ExecFailure).status ?? 1;
    }

    // Assert
    expect(exitCode).not.toBe(0);
  });
});
