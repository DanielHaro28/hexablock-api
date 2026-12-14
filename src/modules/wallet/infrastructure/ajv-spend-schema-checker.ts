import type { FieldProblem as FieldError } from '../../../common/application/request-problems.js';
import { ContractSchemaValidator } from '../../../common/infrastructure/contract-schema-validator.js';
import type { ISpendSchemaChecker } from '../application/spend-schema-checker.js';

const FILES = ['common.schema.json', 'wallet.schema.json'] as const;

/**
 * Adapter of `ISpendSchemaChecker`: the part `spendBatch` of `wallet.schema.json` (D-23), which is copied next to
 * the code in the image. It is read and compiled once.
 */
export class AjvSpendSchemaChecker implements ISpendSchemaChecker {
  private constructor(private readonly batch: ContractSchemaValidator) {}

  static async create(): Promise<AjvSpendSchemaChecker> {
    return new AjvSpendSchemaChecker(
      await ContractSchemaValidator.create(FILES, 'wallet.schema.json#/$defs/spendBatch'),
    );
  }

  checkBatch(body: unknown): FieldError[] {
    return this.batch.check(body);
  }
}
