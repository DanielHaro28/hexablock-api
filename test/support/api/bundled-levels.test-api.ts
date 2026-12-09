import { expect } from '@jest/globals';
import { type FieldError, InvalidLevelError } from '../../../src/common/domain/domain-error.js';
import type {
  BundledLevelFile,
  IBundledLevelSource,
} from '../../../src/modules/levels/application/bundled-level-source.js';
import type { ValidatedLevel } from '../../../src/modules/levels/application/level-repository.js';
import {
  type PublishSummary,
  PublishBundledLevelsUseCase,
} from '../../../src/modules/levels/application/publish-bundled-levels.use-case.js';
import { InMemoryLevelRepository } from '../fake-level-repository.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { levelValidator } from './level-validation.test-api.js';

/** Hand-written stub of the bundled files (D-56): it answers the files the test gives it. */
class StubBundledLevelSource implements IBundledLevelSource {
  constructor(private readonly files: readonly BundledLevelFile[]) {}

  load(): Promise<readonly BundledLevelFile[]> {
    return Promise.resolve(this.files);
  }
}

/**
 * The publication of the levels bundled in the app when the API is deployed, as a test sees it (D-61, D-231):
 * `given…` chooses the files of the copy and the levels already stored, a single `when…` runs
 * `PublishBundledLevelsUseCase` over them, and `then…` checks the summary, the error and the levels stored.
 */
export class BundledLevelsTestApi {
  private readonly files: BundledLevelFile[] = [];
  private readonly repository = new InMemoryLevelRepository();
  private before = new Map<string, ValidatedLevel>();
  private summary: PublishSummary | undefined;
  private error: unknown;

  /** A file of the copy, at its path inside the copy (`hexa-fit/fit-hex-001.json`). */
  givenTheFile(path: string, content: unknown): this {
    this.files.push({ path, content });
    return this;
  }

  /** A level already stored: by an earlier start or by an administrator with LVL-02. */
  givenThePublishedLevel(level: LevelJson): this {
    this.repository.store(level);
    return this;
  }

  /** Every file given so far is already stored, as an earlier start left it. */
  givenAnEarlierStartPublishedThem(): this {
    for (const file of this.files) this.repository.store(file.content as LevelJson);
    return this;
  }

  async whenTheBundledLevelsArePublished(): Promise<void> {
    this.before = new Map(this.repository.published);
    const publish = new PublishBundledLevelsUseCase(
      new StubBundledLevelSource(this.files),
      await levelValidator(),
      this.repository,
    );
    try {
      this.summary = await publish.execute();
    } catch (error) {
      this.error = error;
    }
  }

  thenTheSummaryIs(summary: PublishSummary): void {
    expect(this.error).toBeUndefined();
    expect(this.summary).toEqual(summary);
  }

  thenThePublishedLevelsAre(...ids: readonly string[]): void {
    expect([...this.repository.published.keys()].sort()).toEqual(ids);
  }

  thenTheStoredLevelIs(level: LevelJson): void {
    expect(this.repository.published.get(level['id'] as string)?.document).toEqual(level);
  }

  thenTheStoredVersionIs(version: number, id = 'fit-hex-001'): void {
    expect(this.repository.published.get(id)?.version).toBe(version);
  }

  /** The stored levels are the ones before the run, untouched. */
  thenNothingChanged(): void {
    expect(this.repository.published).toEqual(this.before);
  }

  thenNothingIsPublished(): void {
    expect(this.repository.published.size).toBe(0);
  }

  /** Every error names the file, so the log of the start says which one to fix (RN-COM-71). */
  thenItRejectsTheCopyNaming(path: string): void {
    expect(this.error).toBeInstanceOf(InvalidLevelError);
    const errors: readonly FieldError[] = (this.error as InvalidLevelError).errors;
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((error) => error.pointer.startsWith(`${path}#`))).toBe(true);
  }

  thenItRejectsTheCopyWith(pointer: string, code: string): void {
    expect(this.error).toMatchObject({ errors: [{ pointer, code }] });
  }
}
