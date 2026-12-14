import { maskEmail } from '../domain/admin-policies.js';
import type { AdminUserRecord, AdminUserSummary } from './admin-models.js';

/** Converts an internal user record to the public read-only summary with masked email. */
export function toAdminUserSummary(user: AdminUserRecord): AdminUserSummary {
  return {
    id: user.id,
    displayName: user.displayName,
    emailMasked: maskEmail(user.email),
    role: user.role,
    createdAt: user.createdAt,
  };
}
