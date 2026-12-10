import type { FieldError } from '../../src/common/domain/domain-error.js';
import type { ISpendSchemaChecker } from '../../src/modules/wallet/application/spend-schema-checker.js';

/** Hand-written fake of `ISpendSchemaChecker` (D-56): it answers the errors a test gives it. */
export class FakeSpendSchemaChecker implements ISpendSchemaChecker {
  readonly batches: unknown[] = [];

  constructor(private readonly errors: readonly FieldError[] = []) {}

  checkBatch(body: unknown): FieldError[] {
    this.batches.push(body);
    return [...this.errors];
  }
}
