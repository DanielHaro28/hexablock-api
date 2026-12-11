import type { FieldError } from '../../../common/domain/domain-error.js';

/**
 * Port of the schema check of a batch of spends. The adapter uses `spendBatch` of `wallet.schema.json`, so the app
 * and the API accept the same bodies (D-23).
 */
export interface ISpendSchemaChecker {
  /** The body of `POST /v1/me/wallet/spends` against `spendBatch`: at most 100 entries, each one well formed. */
  checkBatch(body: unknown): FieldError[];
}
