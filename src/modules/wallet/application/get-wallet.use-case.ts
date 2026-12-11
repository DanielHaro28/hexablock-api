import type { UseCase } from '../../../common/application/use-case.js';
import type { ISpendHistory } from './spend-history.js';
import type { WalletCalculator, WalletView } from './wallet-calculator.js';

export interface GetWalletInput {
  /** Always the user of the JWT, never one from the URL or the body (SEC-API-01). */
  readonly userId: string;
}

/**
 * ECO-03: the honey and the inventory of the user (RN-ECO-21, 31, 34): the honey earned with the consolidated
 * progress, the jars spent, the balance, the inventory and the kept history, so a new phone recovers them.
 */
export class GetWalletUseCase implements UseCase<GetWalletInput, WalletView> {
  constructor(
    private readonly history: ISpendHistory,
    private readonly wallets: WalletCalculator,
  ) {}

  async execute(input: GetWalletInput): Promise<WalletView> {
    return this.wallets.walletOf(input.userId, await this.history.findAllOf(input.userId));
  }
}
