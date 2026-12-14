import { IsIn } from 'class-validator';
import { GAME_IDS, type GameId } from '../application/progress-options.js';

/**
 * The path of `PUT /v1/me/progress/{gameId}` (`GameIdPath` of the contract). A variant that is not in the closed
 * list is a 400, not a 404 (SEC-API-06). The body is not a DTO: the use case checks it against `progressUpdate`.
 */
export class SyncProgressParams {
  @IsIn(GAME_IDS)
  gameId!: GameId;
}
