import type { LevelEntitlement } from '../domain/reward-policy.js';

/** Port of the preserved level reward entitlements of a user (RN-COM-74, RN-ECO-12, RN-ECO-14). */
export interface ILevelEntitlementReader {
  findAllOf(userId: string): Promise<readonly LevelEntitlement[]>;
}
