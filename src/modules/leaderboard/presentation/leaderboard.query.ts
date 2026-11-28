import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import type { Topology } from '../../levels/domain/level-topologies.js';
import { GAME_IDS, type GameId } from '../../progress/domain/progress.js';

/** The path of `GET /v1/leaderboard/{gameId}` (`GameIdPath`): a closed list, so an unknown variant is a 400. */
export class LeaderboardParams {
  @IsIn(GAME_IDS)
  gameId!: GameId;
}

/**
 * The query of `GET /v1/leaderboard/{gameId}` (`topology`, `levelId`, `limit` and `offset` of the contract). It has
 * no user: the own position comes only from the token (SEC-API-01), and an unknown parameter is a 400.
 */
export class LeaderboardQueryDto {
  @IsIn(['hex', 'square', 'tri', 'cube'])
  topology!: Topology;

  /** `levelId` of `common.schema.json`. Whether it exists for that variant and topology is the use case's (404). */
  @IsOptional()
  @Matches(/^(fit|sort)-(hex|square|tri|cube|any)-[0-9]{3,4}$/)
  levelId?: string;

  /** Query parameters arrive as text, so `@Type` turns them into numbers before they are validated. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  offset?: number;
}
