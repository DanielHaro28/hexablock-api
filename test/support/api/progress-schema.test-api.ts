import { expect } from '@jest/globals';
import type { FieldError } from '../../../src/common/domain/domain-error.js';
import { ContractSchemaValidator } from '../../../src/common/infrastructure/contract-schema-validator.js';
import type { GameProgress } from '../../../src/modules/progress/domain/progress.js';
import { AjvProgressSchemaChecker } from '../../../src/modules/progress/infrastructure/ajv-progress-schema-checker.js';

/** The schemas are compiled once for every test: compiling them is slow and they never change. */
let compiled: Promise<AjvProgressSchemaChecker> | undefined;
let compiledAllProgress: Promise<ContractSchemaValidator> | undefined;

/**
 * The check of the progress against `progress.schema.json`, `AjvProgressSchemaChecker`, as a test sees it
 * (RN-COM-86, D-231, ESTRATEGIA-PRUEBAS §5.1): a single `when…` checks a body of the update or the progress that
 * results for the variant of the route, and `then…` reads the errors it reports. It hides how the schemas load.
 */
export class ProgressSchemaTestApi {
  private reports: FieldError[][] = [];

  /** The body of the update that carries the sections of `progress`. */
  async whenTheUpdateIsChecked(progress: GameProgress): Promise<void> {
    await this.whenTheBodyIsChecked({ sections: progress.sections });
  }

  /** `body`, as it arrived, against `progressUpdate`. */
  async whenTheBodyIsChecked(body: unknown): Promise<void> {
    const checker = await ProgressSchemaTestApi.checker();
    this.reports = [checker.checkUpdate(body)];
  }

  /** Each progress against `gameProgress`, with the shape of its own `gameId`. */
  async whenTheProgressIsChecked(...progresses: readonly unknown[]): Promise<void> {
    const checker = await ProgressSchemaTestApi.checker();
    this.reports = progresses.map((progress) => checker.checkGameProgress(progress));
  }

  /** Response of `GET /v1/me/progress` against `allProgress` in `progress.schema.json`. */
  async whenAllProgressIsChecked(body: unknown): Promise<void> {
    const validator = await ProgressSchemaTestApi.allProgressValidator();
    this.reports = [validator.check(body)];
  }

  thenItIsAccepted(): void {
    for (const errors of this.reports) expect(errors).toEqual([]);
  }

  thenItIsRejected(): void {
    for (const errors of this.reports) expect(errors.length).toBeGreaterThan(0);
  }

  thenItReports(error: FieldError): void {
    expect(this.reports[0]).toContainEqual(error);
  }

  /** The errors of the first check, all of them and in their order. */
  thenItReportsExactly(errors: readonly FieldError[]): void {
    expect(this.reports[0]).toEqual(errors);
  }

  thenTheErrorsNeverShow(text: string): void {
    expect(JSON.stringify(this.reports)).not.toContain(text);
  }

  private static checker(): Promise<AjvProgressSchemaChecker> {
    compiled ??= AjvProgressSchemaChecker.create();
    return compiled;
  }

  private static allProgressValidator(): Promise<ContractSchemaValidator> {
    compiledAllProgress ??= ContractSchemaValidator.create(
      ['common.schema.json', 'progress.schema.json'],
      'progress.schema.json#/$defs/allProgress',
    );
    return compiledAllProgress;
  }
}
