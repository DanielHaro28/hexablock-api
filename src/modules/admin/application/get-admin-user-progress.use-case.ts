import type { UseCase } from '../../../common/application/use-case.js';
import { NotFoundError } from '../../../common/domain/domain-error.js';
import type { AdminUserProgressView } from './admin-models.js';
import type { IAdminUserReader } from './admin-readers.js';
import { toAdminUserSummary } from './admin-user-mapper.js';

/** Reads a single user's progress sections and activity counts with masked email. */
export class GetAdminUserProgressUseCase implements UseCase<string, AdminUserProgressView> {
  constructor(private readonly reader: IAdminUserReader) {}

  async execute(userId: string): Promise<AdminUserProgressView> {
    const record = await this.reader.findUserProgress(userId);
    if (record === undefined) throw new NotFoundError();
    return {
      user: toAdminUserSummary(record.user),
      progress: record.progress,
      bestAttemptsCount: record.bestAttemptsCount,
      spendsCount: record.spendsCount,
    };
  }
}
