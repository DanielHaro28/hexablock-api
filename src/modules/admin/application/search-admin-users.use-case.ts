import type { UseCase } from '../../../common/application/use-case.js';
import { normalizePagination, normalizeSearchQuery } from '../domain/admin-policies.js';
import type { AdminPage, AdminUsersQuery, AdminUserSummary } from './admin-models.js';
import type { IAdminUserReader } from './admin-readers.js';
import { toAdminUserSummary } from './admin-user-mapper.js';

/** Searches users by displayName or email and returns masked summaries only. */
export class SearchAdminUsersUseCase implements UseCase<
  AdminUsersQuery,
  AdminPage<AdminUserSummary>
> {
  constructor(private readonly reader: IAdminUserReader) {}

  async execute(query: AdminUsersQuery): Promise<AdminPage<AdminUserSummary>> {
    const { limit, offset } = normalizePagination(query.limit, query.offset);
    const page = await this.reader.searchUsers({
      q: normalizeSearchQuery(query.q),
      limit,
      offset,
    });
    return {
      items: page.items.map(toAdminUserSummary),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
    };
  }
}
