import type { ILevelCatalog } from '../../levels/application/level-catalog.js';
import type { IProgressRepository } from '../../progress/application/progress-repository.js';
import type { GameProgress } from '../../progress/domain/progress.js';
import { rewardOf } from '../domain/reward-policy.js';
import { Wallet, type SpendEntry } from '../domain/wallet.js';
import type { IEconomySource } from './economy-source.js';
import type { ILevelEntitlementReader } from './level-entitlement-reader.js';

/** `wallet` of the contract (`wallet.schema.json#/$defs/wallet`). */
export interface WalletView {
  /** The honey earned with the consolidated progress (RN-ECO-10, 31): the phone never sends it. */
  readonly earned: number;
  readonly spent: number;
  /** `earned` − `spent`; negative after two phones spent offline (RN-ECO-32). */
  readonly balance: number;
  /** The units of each power, theme and avatar: the gifts of the achievements + bought − used (RN-ECO-21). */
  readonly inventory: Readonly<Record<string, number>>;
  /** The kept entries, oldest first (RN-ECO-34). */
  readonly history: readonly SpendEntry[];
}

/**
 * The wallet of a user, the same for both use cases of `wallet` (RN-ECO-21, 31): the honey is computed every time
 * with `rewardOf` over the stored progress (already consolidated, RN-COM-80), the published levels the player
 * completed (their place and `variant` section, D-274), any preserved entitlements from prior level versions
 * (RN-COM-74, RN-ECO-12, RN-ECO-14) and the economy configuration; then `Wallet.of` adds the history with the catalog.
 */
export class WalletCalculator {
  constructor(
    private readonly progress: IProgressRepository,
    private readonly levels: ILevelCatalog,
    private readonly economy: IEconomySource,
    private readonly entitlements: ILevelEntitlementReader,
  ) {}

  /** The wallet of `userId` with `history`, the entries it keeps, oldest first. */
  async walletOf(userId: string, history: readonly SpendEntry[]): Promise<WalletView> {
    const progress = await this.progress.findAllOf(userId);
    const [levels, entitlements] = await Promise.all([
      this.levels.findDetailsByIds(playedLevelIds(progress)),
      this.entitlements.findAllOf(userId),
    ]);
    const wallet = Wallet.of({
      earnings: rewardOf(progress, levels, this.economy.config(), entitlements),
      entries: history,
      catalog: this.economy.catalog(),
    });
    return {
      earned: wallet.earned,
      spent: wallet.spent,
      balance: wallet.balance,
      inventory: Object.fromEntries(wallet.inventory),
      history,
    };
  }
}

/** The ids of the levels completed in some topology, once each. */
function playedLevelIds(progress: readonly GameProgress[]): string[] {
  const ids = new Set<string>();
  for (const game of progress) {
    for (const section of Object.values(game.sections)) {
      if (section.kind === 'levels') Object.keys(section.levels).forEach((id) => ids.add(id));
    }
  }
  return [...ids];
}
