import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from '@jest/globals';
import { LevelValidator } from '../../../../src/modules/levels/application/level-validator.js';
import { AjvLevelSchemaChecker } from '../../../../src/modules/levels/infrastructure/ajv-level-schema-checker.js';
import { FileBundledLevelSource } from '../../../../src/modules/levels/infrastructure/file-bundled-level-source.js';

/** The copy that the image carries (D-61). */
const BUNDLED = resolve(import.meta.dirname, '../../../../prisma/seed/levels');

/**
 * The content of the copy, not the reader: a level that the app accepts but the API would reject must fail here,
 * in the unit tests, and not when the container starts on EC2.
 */
describe('D-61 · the copy of the levels bundled in the app', () => {
  let validator: LevelValidator;

  beforeAll(async () => {
    validator = new LevelValidator(await AjvLevelSchemaChecker.create());
  });

  it('should_pass_the_rules_of_LVL-02_when_every_bundled_level_is_validated', async () => {
    // Arrange
    const files = await new FileBundledLevelSource(BUNDLED).load();

    // Act
    const levels = files.map((file) => validator.validate(file.content));

    // Assert: the 25 levels of D-61, each with its own id
    expect(levels).toHaveLength(25);
    expect(new Set(levels.map((level) => level.id)).size).toBe(25);
  });
});
