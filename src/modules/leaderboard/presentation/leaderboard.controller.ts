import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import type { UseCase } from '../../../common/application/use-case.js';
import { PublicWithOptionalUser } from '../../../common/presentation/public.js';
import type { AuthenticatedUser } from '../../auth/application/token-verifier.js';
import { OptionalCurrentUser } from '../../auth/presentation/current-user.decorator.js';
import type { GetLeaderboardInput, Leaderboard } from '../application/get-leaderboard.use-case.js';
import { GET_LEADERBOARD } from '../leaderboard.tokens.js';
import { LeaderboardParams, LeaderboardQueryDto } from './leaderboard.query.js';

/** The page size when the request does not say one (`Limit` of the contract). */
const DEFAULT_LIMIT = 20;

/**
 * Thin controller of the ranking. It is public, and with a valid token it also answers the own position (`me`). The
 * user comes only from the token; the query cannot name one (SEC-API-01, RN-COM-106).
 */
@Controller('v1/leaderboard')
export class LeaderboardController {
  constructor(
    @Inject(GET_LEADERBOARD)
    private readonly getLeaderboard: UseCase<GetLeaderboardInput, Leaderboard>,
  ) {}

  @PublicWithOptionalUser()
  @Get(':gameId')
  get(
    @Param() params: LeaderboardParams,
    @Query() query: LeaderboardQueryDto,
    @OptionalCurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<Leaderboard> {
    return this.getLeaderboard.execute({
      gameId: params.gameId,
      topology: query.topology,
      levelId: query.levelId ?? null,
      limit: query.limit ?? DEFAULT_LIMIT,
      offset: query.offset ?? 0,
      ...(user === undefined ? {} : { userId: user.userId }),
    });
  }
}
