import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { InvalidLevelError } from '../../../../src/common/domain/domain-error.js';
import { LevelValidator } from '../../../../src/modules/levels/application/level-validator.js';
import { AjvLevelSchemaChecker } from '../../../../src/modules/levels/infrastructure/ajv-level-schema-checker.js';
import { FileBundledLevelSource } from '../../../../src/modules/levels/infrastructure/file-bundled-level-source.js';

/** The copy that the image carries (D-61). */
const BUNDLED = resolve(import.meta.dirname, '../../../../prisma/seed/levels');

describe('D-61 · FileBundledLevelSource', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'bundled-levels-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function write(path: string, text: string): void {
    const target = join(root, ...path.split('/'));
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, text, 'utf8');
  }

  it('should_read_every_json_file_of_the_folders_ordered_by_path', async () => {
    // Arrange
    write('hexa-sort/sort-any-001.json', '{"id":"sort-any-001"}');
    write('hexa-fit/fit-hex-002.json', '{"id":"fit-hex-002"}');
    write('hexa-fit/fit-hex-001.json', '{"id":"fit-hex-001"}');
    write('hexa-fit/notes.txt', 'not a level');

    // Act
    const files = await new FileBundledLevelSource(root).load();

    // Assert
    expect(files).toEqual([
      { path: 'hexa-fit/fit-hex-001.json', content: { id: 'fit-hex-001' } },
      { path: 'hexa-fit/fit-hex-002.json', content: { id: 'fit-hex-002' } },
      { path: 'hexa-sort/sort-any-001.json', content: { id: 'sort-any-001' } },
    ]);
  });

  it('should_name_the_file_when_it_is_not_json', async () => {
    // Arrange
    write('hexa-fit/fit-hex-001.json', '{"id": ');

    // Act
    const result = new FileBundledLevelSource(root).load();

    // Assert
    await expect(result).rejects.toBeInstanceOf(InvalidLevelError);
    await expect(result).rejects.toMatchObject({
      errors: [{ pointer: 'hexa-fit/fit-hex-001.json#', code: 'invalid-json' }],
    });
  });

  it('should_answer_no_files_when_the_folder_is_empty', async () => {
    // Arrange: the folder exists but has no levels

    // Act
    const files = await new FileBundledLevelSource(root).load();

    // Assert
    expect(files).toEqual([]);
  });
});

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
