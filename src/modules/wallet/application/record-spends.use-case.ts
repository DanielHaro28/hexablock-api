import type { UseCase } from '../../../common/application/use-case.js';
import { ValidationError } from '../../../common/domain/domain-error.js';
import { validateSpends, type SpendOutcome } from '../domain/spend-validator.js';
import type { SpendEntry } from '../domain/wallet.js';
import type { IEconomySource } from './economy-source.js';
import type { ISpendSchemaChecker } from './spend-schema-checker.js';
import type { ISpendTransactionRunner } from './spend-transaction-runner.js';
import type { WalletCalculator, WalletView } from './wallet-calculator.js';

export interface RecordSpendsInput {
  /** Always the user of the JWT, never one from the URL or the body (SEC-API-01). */
  readonly userId: string;
  /** The body as it arrived: it is validated here, not trusted. */
  readonly body: unknown;
}

/** `spendResult` of the contract: one outcome per entry, in the order of the batch, and the wallet after it. */
export interface SpendResult {
  readonly results: readonly SpendOutcome[];
  readonly wallet: WalletView;
}

/**
 * ECO-03: a batch of spends of the phone's queue (RN-ECO-30 to 33, ARQ-04-API §7). In order:
 *
 * 1. the body fits `spendBatch`: at most 100 well-formed entries (400, nothing is kept);
 * 2. in one transaction, with the row of the user locked, each entry is validated on its own against the catalog
 *    and the kept history (`validateSpends`), and only the accepted entries whose id is new are kept. A repeated
 *    id is accepted and changes nothing; the balance is not checked (RN-ECO-32);
 * 3. the answer is the outcome of every entry and the wallet with the history after the batch.
 */
export class RecordSpendsUseCase implements UseCase<RecordSpendsInput, SpendResult> {
  constructor(
    private readonly schema: ISpendSchemaChecker,
    private readonly economy: IEconomySource,
    private readonly transactions: ISpendTransactionRunner,
    private readonly wallets: WalletCalculator,
  ) {}

  async execute(input: RecordSpendsInput): Promise<SpendResult> {
    const errors = this.schema.checkBatch(input.body);
    if (errors.length > 0) throw new ValidationError(errors);
    const incoming = (input.body as { entries: SpendEntry[] }).entries;

    const { results, history } = await this.transactions.run(async (unit) => {
      await unit.lockUser(input.userId);
      const kept = await unit.findAllOf(input.userId);
      const validation = validateSpends(this.economy.catalog(), kept, incoming);
      if (validation.toStore.length === 0) return { results: validation.outcomes, history: kept };

      await unit.add(input.userId, validation.toStore);
      // Read back, so the answer has the history exactly as it is kept, in its order
      return { results: validation.outcomes, history: await unit.findAllOf(input.userId) };
    });
    return { results, wallet: await this.wallets.walletOf(input.userId, history) };
  }
}
