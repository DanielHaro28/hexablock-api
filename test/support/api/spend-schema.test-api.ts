import { expect } from '@jest/globals';
import type { FieldError } from '../../../src/common/domain/domain-error.js';
import type { SpendEntry } from '../../../src/modules/wallet/domain/wallet.js';
import { AjvSpendSchemaChecker } from '../../../src/modules/wallet/infrastructure/ajv-spend-schema-checker.js';

/** The schemas are compiled once for every test: compiling them is slow and they never change. */
let compiled: Promise<AjvSpendSchemaChecker> | undefined;

/**
 * The check of a batch of spends against `spendBatch` of `wallet.schema.json`, `AjvSpendSchemaChecker`, as a test
 * sees it (RN-ECO-30, SEC-API-06, D-231, ESTRATEGIA-PRUEBAS §5.1): a single `when…` checks a body, and `then…` reads
 * the errors it reports. It hides how the schemas load.
 */
export class SpendSchemaTestApi {
  private errors: FieldError[] = [];

  /** The body of a batch with these entries. */
  async whenTheBatchIsChecked(...entries: readonly unknown[]): Promise<void> {
    await this.whenTheBodyIsChecked({ entries });
  }

  /** The body of a batch with `count` copies of `entry`. */
  async whenABatchOfIsChecked(count: number, entry: SpendEntry): Promise<void> {
    await this.whenTheBatchIsChecked(...Array.from({ length: count }, () => entry));
  }

  /** `body`, as it arrived, against `spendBatch`. */
  async whenTheBodyIsChecked(body: unknown): Promise<void> {
    compiled ??= AjvSpendSchemaChecker.create();
    this.errors = (await compiled).checkBatch(body);
  }

  thenItIsAccepted(): void {
    expect(this.errors).toEqual([]);
  }

  thenItReports(error: FieldError): void {
    expect(this.errors).toContainEqual(error);
  }
}
