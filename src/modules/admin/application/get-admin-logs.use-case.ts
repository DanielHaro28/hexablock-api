import type {
  ILogBufferReader,
  LogBufferSnapshot,
} from '../../../common/application/log-buffer.js';
import type { UseCase } from '../../../common/application/use-case.js';
import { normalizePagination, normalizeSearchQuery } from '../domain/admin-policies.js';
import type { AdminLogsQuery } from './admin-models.js';

const DEFAULT_LOGS_LIMIT = 100;
const MAX_LOGS_LIMIT = 200;

/** Reads recent buffered API log entries with optional level, correlationId and text filters. */
export class GetAdminLogsUseCase implements UseCase<AdminLogsQuery, LogBufferSnapshot> {
  constructor(private readonly reader: ILogBufferReader) {}

  async execute(query: AdminLogsQuery): Promise<LogBufferSnapshot> {
    const { limit } = normalizePagination(query.limit, 0, MAX_LOGS_LIMIT, DEFAULT_LOGS_LIMIT);
    return this.reader.query({
      level: query.level,
      correlationId: normalizeSearchQuery(query.correlationId, 64),
      q: normalizeSearchQuery(query.q, 120),
      limit,
    });
  }
}
