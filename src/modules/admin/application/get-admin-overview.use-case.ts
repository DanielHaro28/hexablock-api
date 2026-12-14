import type { UseCase } from '../../../common/application/use-case.js';
import type { AdminOverview } from './admin-models.js';
import type { IAdminOverviewReader } from './admin-readers.js';

/** Returns read-only total counts for the admin panel overview. */
export class GetAdminOverviewUseCase implements UseCase<void, AdminOverview> {
  constructor(private readonly reader: IAdminOverviewReader) {}

  execute(): Promise<AdminOverview> {
    return this.reader.readOverview();
  }
}
