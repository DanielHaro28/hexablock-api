import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect } from '@jest/globals';
import { InvalidLevelError } from '../../../src/common/domain/domain-error.js';
import type { BundledLevelFile } from '../../../src/modules/levels/application/bundled-level-source.js';
import type { ValidatedLevel } from '../../../src/modules/levels/application/level-repository.js';
import { FileBundledLevelSource } from '../../../src/modules/levels/infrastructure/file-bundled-level-source.js';
import { levelValidator } from './level-validation.test-api.js';

/** The copy that the image carries (D-61). */
const BUNDLED = resolve(import.meta.dirname, '../../../prisma/seed/levels');

/**
 * The files of the levels bundled in the app, as a test sees them (D-61, D-231): `given…` writes files in a
 * temporary folder or chooses the real copy, a single `when…` reads it with `FileBundledLevelSource` (and, for the
 * copy, validates every level with the rules of LVL-02), and `then…` checks what was read.
 *
 * The temporary folder is removed as soon as the `when…` has read it.
 */
export class BundledLevelFilesTestApi {
  private root: string | undefined;
  private temporary = false;
  private files: readonly BundledLevelFile[] = [];
  private levels: readonly ValidatedLevel[] = [];
  private error: unknown;

  /** A file of a temporary copy, at its path inside the copy, with its text as it is written. */
  givenTheFile(path: string, text: string): this {
    const target = join(this.temporaryRoot(), ...path.split('/'));
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, text, 'utf8');
    return this;
  }

  /** A temporary copy that has no files. */
  givenAnEmptyFolder(): this {
    this.temporaryRoot();
    return this;
  }

  /** `prisma/seed/levels`, the copy the image carries. */
  givenTheCopyBundledInTheApp(): this {
    this.root = BUNDLED;
    return this;
  }

  async whenTheCopyIsRead(): Promise<void> {
    try {
      this.files = await this.source().load();
    } catch (error) {
      this.error = error;
    } finally {
      this.removeTheTemporaryFolder();
    }
  }

  /** The copy is read and every level passes the `LevelValidator` of LVL-02; an invalid one fails the test. */
  async whenEveryLevelOfTheCopyIsValidated(): Promise<void> {
    const validator = await levelValidator();
    const files = await this.source().load();
    this.levels = files.map((file) => validator.validate(file.content));
  }

  thenTheFilesAre(...files: readonly BundledLevelFile[]): void {
    expect(this.error).toBeUndefined();
    expect(this.files).toEqual(files);
  }

  thenNoFilesAreRead(): void {
    expect(this.error).toBeUndefined();
    expect(this.files).toEqual([]);
  }

  thenItRejectsTheFileWith(pointer: string, code: string): void {
    expect(this.error).toBeInstanceOf(InvalidLevelError);
    expect(this.error).toMatchObject({ errors: [{ pointer, code }] });
  }

  thenTheValidLevelsAre(count: number): void {
    expect(this.levels).toHaveLength(count);
  }

  thenEachLevelHasItsOwnId(): void {
    expect(new Set(this.levels.map((level) => level.id)).size).toBe(this.levels.length);
  }

  private temporaryRoot(): string {
    if (this.root === undefined) {
      this.root = mkdtempSync(join(tmpdir(), 'bundled-levels-'));
      this.temporary = true;
    }
    return this.root;
  }

  private source(): FileBundledLevelSource {
    if (this.root === undefined) throw new Error('No copy was given');
    return new FileBundledLevelSource(this.root);
  }

  private removeTheTemporaryFolder(): void {
    if (this.temporary && this.root !== undefined)
      rmSync(this.root, { recursive: true, force: true });
  }
}
