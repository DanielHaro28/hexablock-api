import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { InvalidLevelError } from '../../../../src/common/domain/domain-error.js';
import type {
  BundledLevelFile,
  IBundledLevelSource,
} from '../../../../src/modules/levels/application/bundled-level-source.js';
import { LevelValidator } from '../../../../src/modules/levels/application/level-validator.js';
import { PublishBundledLevelsUseCase } from '../../../../src/modules/levels/application/publish-bundled-levels.use-case.js';
import { AjvLevelSchemaChecker } from '../../../../src/modules/levels/infrastructure/ajv-level-schema-checker.js';
import { InMemoryLevelRepository } from '../../../support/fake-level-repository.js';

const EXAMPLES = resolve(import.meta.dirname, '../../../../docs/contracts/examples');

type Json = Record<string, unknown>;

/** A level of the contract examples, a fresh copy for each test, with the version the test needs. */
function level(file: string, version = 1): Json {
  const json = JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as Json;
  return { ...json, version };
}

const fitHex001 = (version = 1) => level('E-HF-NIVEL.fit-hex-001.level.json', version);
const sortAny001 = (version = 1) => level('sort-any-001.level.json', version);

/** Hand-written stub of the bundled files (D-56): it answers the files the test gives it. */
class StubBundledLevelSource implements IBundledLevelSource {
  constructor(private readonly files: readonly BundledLevelFile[]) {}

  load(): Promise<readonly BundledLevelFile[]> {
    return Promise.resolve(this.files);
  }
}

function file(path: string, content: unknown): BundledLevelFile {
  return { path, content };
}

describe('D-61 · PublishBundledLevelsUseCase', () => {
  let validator: LevelValidator;
  let levels: InMemoryLevelRepository;

  function publisher(...files: BundledLevelFile[]): PublishBundledLevelsUseCase {
    return new PublishBundledLevelsUseCase(new StubBundledLevelSource(files), validator, levels);
  }

  beforeAll(async () => {
    validator = new LevelValidator(await AjvLevelSchemaChecker.create());
  });

  beforeEach(() => {
    levels = new InMemoryLevelRepository();
  });

  it('should_create_every_level_when_none_is_published', async () => {
    // Arrange
    const publish = publisher(
      file('hexa-fit/fit-hex-001.json', fitHex001()),
      file('hexa-sort/sort-any-001.json', sortAny001()),
    );

    // Act
    const summary = await publish.execute();

    // Assert
    expect(summary).toEqual({ created: 2, updated: 0, unchanged: 0 });
    expect([...levels.published.keys()].sort()).toEqual(['fit-hex-001', 'sort-any-001']);
    expect(levels.published.get('fit-hex-001')?.document).toEqual(fitHex001());
  });

  it('should_update_a_level_when_the_file_has_a_higher_version (RN-COM-72)', async () => {
    // Arrange
    await publisher(file('hexa-fit/fit-hex-001.json', fitHex001(1))).execute();

    // Act
    const summary = await publisher(file('hexa-fit/fit-hex-001.json', fitHex001(2))).execute();

    // Assert
    expect(summary).toEqual({ created: 0, updated: 1, unchanged: 0 });
    expect(levels.published.get('fit-hex-001')?.version).toBe(2);
  });

  it('should_keep_the_stored_level_when_its_version_is_higher_than_the_file (RN-COM-72)', async () => {
    // Arrange: an administrator already published version 3 with LVL-02
    await publisher(file('hexa-fit/fit-hex-001.json', fitHex001(3))).execute();

    // Act
    const summary = await publisher(file('hexa-fit/fit-hex-001.json', fitHex001(1))).execute();

    // Assert
    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 1 });
    expect(levels.published.get('fit-hex-001')?.version).toBe(3);
  });

  it('should_leave_the_levels_as_they_are_when_it_runs_twice', async () => {
    // Arrange
    const files = [
      file('hexa-fit/fit-hex-001.json', fitHex001()),
      file('hexa-sort/sort-any-001.json', sortAny001()),
    ];
    await publisher(...files).execute();
    const before = new Map(levels.published);

    // Act
    const summary = await publisher(...files).execute();

    // Assert
    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 2 });
    expect(levels.published).toEqual(before);
  });

  it('should_publish_nothing_and_name_the_file_when_one_level_is_not_valid (RN-COM-71)', async () => {
    // Arrange: the second level breaks the schema
    const broken = { ...sortAny001(), order: 0 };
    const publish = publisher(
      file('hexa-fit/fit-hex-001.json', fitHex001()),
      file('hexa-sort/sort-any-001.json', broken),
    );

    // Act
    const result = publish.execute();

    // Assert
    await expect(result).rejects.toBeInstanceOf(InvalidLevelError);
    const error = (await result.catch((caught: unknown) => caught)) as InvalidLevelError;
    expect(error.errors.length).toBeGreaterThan(0);
    expect(error.errors.every((e) => e.pointer.startsWith('hexa-sort/sort-any-001.json#'))).toBe(
      true,
    );
    expect(levels.published.size).toBe(0);
  });

  it('should_publish_nothing_when_two_files_declare_the_same_level', async () => {
    // Arrange
    const publish = publisher(
      file('hexa-fit/fit-hex-001.json', fitHex001()),
      file('hexa-fit/fit-hex-001-copy.json', fitHex001()),
    );

    // Act
    const result = publish.execute();

    // Assert
    await expect(result).rejects.toMatchObject({
      errors: [{ pointer: 'hexa-fit/fit-hex-001-copy.json#/id', code: 'duplicate-id' }],
    });
    expect(levels.published.size).toBe(0);
  });

  it('should_publish_nothing_when_there_are_no_files', async () => {
    // Arrange: a copy that did not reach the image must stop the start, not pass silently
    const publish = publisher();

    // Act
    const result = publish.execute();

    // Assert
    await expect(result).rejects.toMatchObject({
      errors: [{ pointer: '', code: 'no-bundled-levels' }],
    });
  });
});
