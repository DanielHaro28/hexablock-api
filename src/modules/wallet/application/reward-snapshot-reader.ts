import type { LevelDetails } from '../../levels/application/level-catalog.js';
import type { LevelEntitlement } from '../domain/reward-policy.js';

/** Consistent snapshot of published level details and a user's preserved entitlements. */
export interface WalletRewardSnapshot {
  readonly levels: readonly LevelDetails[];
  readonly entitlements: readonly LevelEntitlement[];
}

/**
 * Port that reads published level definitions and a user's preserved entitlements from one consistent snapshot
 * so concurrent level updates never mix pre-update entitlements with post-update definitions (RN-COM-74, RN-ECO-12).
 */
export interface IRewardSnapshotReader {
  readForUser(userId: string, levelIds: readonly string[]): Promise<WalletRewardSnapshot>;
}
