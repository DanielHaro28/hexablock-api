import type { UseCase } from '../../../common/application/use-case.js';
import { normalizePagination, normalizeSearchQuery } from '../domain/admin-policies.js';
import type { AdminPage, AdminSpendRecord, AdminSpendsQuery } from './admin-models.js';
import type { IAdminSpendReader } from './admin-readers.js';

/** Lists paginated read-only honey spend entries. */
export class ListAdminSpendsUseCase implements UseCase<
  AdminSpendsQuery,
  AdminPage<AdminSpendRecord>
> {
  constructor(private readonly reader: IAdminSpendReader) {}

  execute(query: AdminSpendsQuery): Promise<AdminPage<AdminSpendRecord>> {
    const { limit, offset } = normalizePagination(query.limit, query.offset);
    return this.reader.listSpends({
      userId: normalizeSearchQuery(query.userId, 64),
      kind: normalizeSearchQuery(query.kind, 32),
      limit,
      offset,
    });
  }
}
