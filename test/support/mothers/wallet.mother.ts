import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SpendRejection } from '../../../src/modules/wallet/domain/spend-validator.js';
import type { SpendEntry, Wallet } from '../../../src/modules/wallet/domain/wallet.js';

const EXAMPLES = resolve(import.meta.dirname, '../../../docs/contracts/examples');

/** The wallet as the contract writes it (`wallet.schema.json#/$defs/wallet`). */
export interface WalletJson {
  readonly earned: number;
  readonly spent: number;
  readonly balance: number;
  readonly inventory: Readonly<Record<string, number>>;
  readonly history: readonly SpendEntry[];
}

/** The answer to a batch as the contract writes it (`spendResult`). */
export interface SpendResultJson {
  readonly results: readonly (
    | { readonly id: string; readonly status: 'accepted' }
    | { readonly id: string; readonly status: 'rejected'; readonly reason: SpendRejection }
  )[];
  readonly wallet: WalletJson;
}

/**
 * The wallet examples of the contract (`docs/contracts/examples`), shared with the app (D-231,
 * ESTRATEGIA-PRUEBAS §5.1). Every call answers a fresh copy.
 */
export class WalletMother {
  /** E-ECO-2: the wallet after the pack of hammers and the two Bombs. */
  static eco2(): WalletJson {
    return example<WalletJson>('E-ECO-2.wallet.json');
  }

  /** E-TND-3: a batch with a pack paid with other jars and an avatar. */
  static tnd3Batch(): readonly SpendEntry[] {
    return example<{ entries: SpendEntry[] }>('E-TND-3.spend-batch.json').entries;
  }

  /** E-TND-3: the answer to that batch, for the profile of E-ECO-1. */
  static tnd3Result(): SpendResultJson {
    return example<SpendResultJson>('E-TND-3.spend-result.json');
  }

  /** The values of `wallet` as the contract writes them, with `history`. */
  static json(wallet: Wallet, history: readonly SpendEntry[]): WalletJson {
    return {
      earned: wallet.earned,
      spent: wallet.spent,
      balance: wallet.balance,
      inventory: Object.fromEntries(wallet.inventory),
      history,
    };
  }
}

function example<T>(file: string): T {
  return JSON.parse(readFileSync(resolve(EXAMPLES, file), 'utf8')) as T;
}
