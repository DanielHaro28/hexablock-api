import type { UseCase } from '../../../common/application/use-case.js';
import { normalizePagination, normalizeSearchQuery } from '../domain/admin-policies.js';
import type { AdminLeaderboardQuery, AdminLeaderboardRecord, AdminPage } from './admin-models.js';
import type { IAdminLeaderboardReader } from './admin-readers.js';

/** Lists paginated read-only ranked best attempts. */
export class ListAdminLeaderboardUseCase implements UseCase<
  AdminLeaderboardQuery,
  AdminPage<AdminLeaderboardRecord>
> {
  constructor(private readonly reader: IAdminLeaderboardReader) {}

  execute(query: AdminLeaderboardQuery): Promise<AdminPage<AdminLeaderboardRecord>> {
    const { limit, offset } = normalizePagination(query.limit, query.offset);
    return this.reader.listLeaderboard({
      gameId: normalizeSearchQuery(query.gameId, 32),
      topology: normalizeSearchQuery(query.topology, 32),
      levelId: normalizeSearchQuery(query.levelId, 64),
      limit,
      offset,
    });
  }
}
