import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import type { UseCase } from '../../../common/application/use-case.js';
import type { AuthenticatedUser } from '../../auth/application/token-verifier.js';
import { CurrentUser } from '../../auth/presentation/current-user.decorator.js';
import type { AllProgress, GetProgressInput } from '../application/get-progress.use-case.js';
import type { SyncProgressInput } from '../application/sync-progress.use-case.js';
import type { GameProgress } from '../domain/progress.js';
import { GET_PROGRESS, SYNC_PROGRESS } from '../progress.tokens.js';
import { SyncProgressParams } from './sync-progress.params.js';

/**
 * Thin controller of `/v1/me/progress`. The path says `me` on purpose: the user is the one of the token and no
 * route, query or body names another (SEC-API-01). Every route here needs a valid token (the guard denies by
 * default).
 */
@Controller('v1/me/progress')
export class ProgressController {
  constructor(
    @Inject(GET_PROGRESS) private readonly getProgress: UseCase<GetProgressInput, AllProgress>,
    @Inject(SYNC_PROGRESS) private readonly syncProgress: UseCase<SyncProgressInput, GameProgress>,
  ) {}

  /** The progress of every variant and topology of the caller (RN-COM-90). */
  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<AllProgress> {
    return this.getProgress.execute({ userId: user.userId });
  }

  /**
   * Sends results of one variant and answers them consolidated (RN-COM-83 to 86). The body is received as it comes:
   * the use case validates it against `progressUpdate` and the shape of the variant, so it is never trusted here.
   */
  @Put(':gameId')
  sync(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: SyncProgressParams,
    @Body() body: unknown,
  ): Promise<GameProgress> {
    return this.syncProgress.execute({ userId: user.userId, gameId: params.gameId, body });
  }
}
