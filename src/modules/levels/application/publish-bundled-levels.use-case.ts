import type { UseCase } from '../../../common/application/use-case.js';
import { type FieldError, InvalidLevelError } from '../../../common/domain/domain-error.js';
import type { BundledLevelFile, IBundledLevelSource } from './bundled-level-source.js';
import type { ILevelRepository, ValidatedLevel } from './level-repository.js';
import type { LevelValidator } from './level-validator.js';

/** How many bundled levels were created, updated with a higher version, or left as they were. */
export interface PublishSummary {
  readonly created: number;
  readonly updated: number;
  readonly unchanged: number;
}

/**
 * D-61: publishes the levels bundled in the app when the API is deployed, so the plausibility check of the sync
 * (RN-COM-108) and the ranking by level know them. Every level passes the same `LevelValidator` as LVL-02
 * (RN-COM-71) and all of them are validated before anything is written, so a bad copy publishes nothing. A level
 * that is stored with the same or a higher version is left as it is: the app keeps the highest version
 * (RN-COM-72), and an administrator may have published a newer one. Levels are never deleted (RN-COM-73, 74).
 * Running it again changes nothing.
 *
 * It is not one transaction: if the database fails half way, some levels are published and the next start
 * publishes the rest. It runs before the API starts, so no administrator can publish at the same time through
 * this container; if another one is still running and publishes the same level in between, the repository
 * answers a conflict and the start fails, and the next start finds the level stored.
 */
export class PublishBundledLevelsUseCase implements UseCase<void, PublishSummary> {
  constructor(
    private readonly source: IBundledLevelSource,
    private readonly validator: LevelValidator,
    private readonly levels: ILevelRepository,
  ) {}

  async execute(): Promise<PublishSummary> {
    const bundled = this.validateAll(await this.source.load());

    const summary = { created: 0, updated: 0, unchanged: 0 };
    for (const level of bundled) {
      const stored = await this.levels.findVersion(level.id);
      if (stored === undefined) {
        await this.levels.create(level);
        summary.created += 1;
      } else if (level.version > stored) {
        await this.levels.update(level);
        summary.updated += 1;
      } else {
        summary.unchanged += 1;
      }
    }
    return summary;
  }

  /** Every file is checked before any is published; each problem names its file in the pointer. */
  private validateAll(files: readonly BundledLevelFile[]): ValidatedLevel[] {
    if (files.length === 0) {
      throw new InvalidLevelError([{ pointer: '', code: 'no-bundled-levels' }]);
    }

    const valid: ValidatedLevel[] = [];
    const errors: FieldError[] = [];
    const seen = new Set<string>();
    for (const file of files) {
      try {
        const level = this.validator.validate(file.content);
        if (seen.has(level.id)) {
          errors.push({ pointer: `${file.path}#/id`, code: 'duplicate-id' });
          continue;
        }
        seen.add(level.id);
        valid.push(level);
      } catch (error) {
        if (!(error instanceof InvalidLevelError)) throw error;
        errors.push(...error.errors.map((e) => ({ ...e, pointer: `${file.path}#${e.pointer}` })));
      }
    }

    if (errors.length > 0) throw new InvalidLevelError(errors);
    return valid;
  }
}
