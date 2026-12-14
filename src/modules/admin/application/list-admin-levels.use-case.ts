import type { UseCase } from '../../../common/application/use-case.js';
import { normalizePagination, normalizeSearchQuery } from '../domain/admin-policies.js';
import type { AdminLevelRecord, AdminLevelsQuery, AdminPage } from './admin-models.js';
import type { IAdminLevelReader } from './admin-readers.js';

/** Lists paginated read-only level metadata. */
export class ListAdminLevelsUseCase implements UseCase<
  AdminLevelsQuery,
  AdminPage<AdminLevelRecord>
> {
  constructor(private readonly reader: IAdminLevelReader) {}

  execute(query: AdminLevelsQuery): Promise<AdminPage<AdminLevelRecord>> {
    const { limit, offset } = normalizePagination(query.limit, query.offset);
    return this.reader.listLevels({
      gameId: normalizeSearchQuery(query.gameId, 32),
      topology: normalizeSearchQuery(query.topology, 32),
      limit,
      offset,
    });
  }
}
