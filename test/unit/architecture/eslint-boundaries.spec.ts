import { describe, expect, it } from '@jest/globals';
import { ESLint } from 'eslint';
import { resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');

describe('ARQ-01-API §8 · ESLint Clean Architecture boundaries (negative tests)', () => {
  const eslint = new ESLint({ cwd: REPO_ROOT });

  async function lintErrorsFor(relativePath: string, code: string): Promise<string[]> {
    const [result] = await eslint.lintText(code, {
      filePath: resolve(REPO_ROOT, relativePath),
    });
    return (result?.messages ?? [])
      .filter((message) => message.severity === 2)
      .map((message) => `${message.ruleId ?? 'syntax'}: ${message.message}`);
  }

  it('should_reject_node_builtins_when_imported_in_domain', async () => {
    // Arrange
    const code = "import { readFile } from 'node:fs/promises';\nexport const fn = readFile;\n";

    // Act
    const errors = await lintErrorsFor('src/modules/levels/domain/level-cursor.ts', code);

    // Assert
    expect(errors.some((error) => error.includes('no-restricted-imports'))).toBe(true);
  });

  it('should_reject_buffer_global_when_used_in_domain', async () => {
    // Arrange
    const code =
      "export const encode = (value: string): string => Buffer.from(value).toString('base64url');\n";

    // Act
    const errors = await lintErrorsFor('src/modules/levels/domain/level-cursor.ts', code);

    // Assert
    expect(errors.some((error) => error.includes('no-restricted-globals'))).toBe(true);
  });

  it('should_reject_nestjs_and_node_builtins_when_imported_in_application', async () => {
    // Arrange
    const code = [
      "import { Injectable } from '@nestjs/common';",
      "import { randomUUID } from 'node:crypto';",
      '@Injectable()',
      'export class SyntheticUseCase { id = randomUUID(); }',
      '',
    ].join('\n');

    // Act
    const errors = await lintErrorsFor('src/modules/auth/application/login.use-case.ts', code);

    // Assert
    expect(
      errors.filter((error) => error.includes('no-restricted-imports')).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('should_reject_prisma_service_and_own_repository_when_imported_in_presentation', async () => {
    // Arrange
    const code = [
      "import { PrismaService } from '../../../prisma/prisma.service.js';",
      "import { PrismaLevelRepository } from '../infrastructure/prisma-level-repository.js';",
      'export class SyntheticController {',
      '  constructor(readonly prisma: PrismaService, readonly repo: PrismaLevelRepository) {}',
      '}',
      '',
    ].join('\n');

    // Act
    const errors = await lintErrorsFor(
      'src/modules/levels/presentation/levels.controller.ts',
      code,
    );

    // Assert
    expect(
      errors.filter((error) => error.includes('no-restricted-imports')).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('should_reject_relative_module_domain_import_when_imported_in_presentation', async () => {
    // Arrange
    const code =
      "import { TOPOLOGIES } from '../domain/level-topologies.js';\nexport const list = TOPOLOGIES;\n";

    // Act
    const errors = await lintErrorsFor(
      'src/modules/levels/presentation/levels.controller.ts',
      code,
    );

    // Assert
    expect(errors.some((error) => error.includes('Only reviewed mappers'))).toBe(true);
  });

  it('should_reject_shared_domain_errors_when_imported_in_presentation', async () => {
    // Arrange
    const code =
      "import { ForbiddenError } from '../../../common/domain/domain-error.js';\nexport const err = new ForbiddenError();\n";

    // Act
    const errors = await lintErrorsFor(
      'src/modules/levels/presentation/levels.controller.ts',
      code,
    );

    // Assert
    expect(errors.some((error) => error.includes('Only reviewed mappers'))).toBe(true);
  });

  it.each([
    ['src/common/presentation/app-throttler-guard.ts', true],
    ['src/common/infrastructure/contract-schema-validator.ts', true],
    ['src/modules/auth/infrastructure/jwt-token-verifier.ts', true],
    ['src/modules/progress/infrastructure/prisma-transaction-runner.ts', true],
    ['src/common/presentation/exception-mapper.ts', false],
    ['src/modules/users/infrastructure/prisma-user-repository.ts', false],
  ] as const)('should_enforce_adapter_boundary_for_%s', async (file, blocked) => {
    // Arrange
    const path = file.startsWith('src/common/') ? '../domain' : '../../../common/domain';
    const code = `import type { FieldError } from '${path}/domain-error.js'; export type Issue = FieldError;`;

    // Act
    const errors = await lintErrorsFor(file, code);

    // Assert
    expect(errors.some((error) => error.includes('Only reviewed mappers'))).toBe(blocked);
  });

  it('should_reject_repository_port_and_token_when_injected_in_presentation', async () => {
    // Arrange
    const code = [
      "import { Inject } from '@nestjs/common';",
      "import { LEVEL_REPOSITORY } from '../levels.tokens.js';",
      "import type { ILevelRepository } from '../application/level-repository.js';",
      'export class SyntheticController {',
      '  constructor(@Inject(LEVEL_REPOSITORY) private readonly repo: ILevelRepository) {}',
      '  version(id: string) {',
      '    return this.repo.findVersion(id);',
      '  }',
      '}',
      '',
    ].join('\n');

    // Act
    const errors = await lintErrorsFor(
      'src/modules/levels/presentation/levels.controller.ts',
      code,
    );

    // Assert
    expect(
      errors.filter((error) => error.includes('no-restricted-imports')).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('should_reject_level_catalog_port_and_token_when_injected_in_presentation', async () => {
    // Arrange
    const code = [
      "import { Inject } from '@nestjs/common';",
      "import { LEVEL_CATALOG } from '../levels.tokens.js';",
      "import type { ILevelCatalog } from '../application/level-catalog.js';",
      'export class SyntheticController {',
      '  constructor(@Inject(LEVEL_CATALOG) private readonly catalog: ILevelCatalog) {}',
      '  read(id: string) {',
      '    return this.catalog.findByIds([id]);',
      '  }',
      '}',
      '',
    ].join('\n');

    // Act
    const errors = await lintErrorsFor(
      'src/modules/levels/presentation/levels.controller.ts',
      code,
    );

    // Assert
    expect(
      errors.filter((error) => error.includes('no-restricted-imports')).length,
    ).toBeGreaterThanOrEqual(2);
  });
});
