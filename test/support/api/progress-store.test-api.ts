import { expect } from '@jest/globals';
import type { GameProgress } from '../../../src/modules/progress/domain/progress.js';
import { PrismaProgressRepository } from '../../../src/modules/progress/infrastructure/prisma-progress-repository.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { UserMother } from '../mothers/user.mother.js';
import { IntegrationDatabase, storeUser } from './integration-database.js';

/**
 * The progress stored in PostgreSQL, read through `PrismaProgressRepository`, as a test sees it (RN-COM-90,
 * D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database; `given…` registers players by their public name and stores their progress, and
 * returns this API so the calls chain; a single `when…` reads the progress of one player; `then…` checks it. It
 * hides the connection and the construction of the repository.
 */
export class ProgressStoreTestApi {
  private readonly repository: PrismaProgressRepository;
  private readonly arrangements: (() => Promise<void>)[] = [];
  private readonly userIds = new Map<string, string>();
  private games: GameProgress[] = [];

  private constructor(private readonly prisma: PrismaService) {
    this.repository = new PrismaProgressRepository(prisma);
  }

  /** A new API over an empty database. */
  static async start(): Promise<ProgressStoreTestApi> {
    return new ProgressStoreTestApi(await IntegrationDatabase.empty());
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  /** A registered player, known by the public name. */
  givenThePlayer(name: string): this {
    this.arrangements.push(async () => {
      await this.userIdOf(name);
    });
    return this;
  }

  /** The player, registered if needed, has this progress stored, one row per variant, in this order. */
  givenTheStoredProgressOf(name: string, ...games: readonly GameProgress[]): this {
    this.arrangements.push(async () => {
      const userId = await this.userIdOf(name);
      for (const game of games) {
        await this.prisma.progress.create({
          data: { userId, gameId: game.gameId, sections: game.sections as object },
        });
      }
    });
    return this;
  }

  async whenTheProgressIsReadOf(name: string): Promise<void> {
    for (const arrangement of this.arrangements.splice(0)) await arrangement();
    this.games = await this.repository.findAllOf(await this.userIdOf(name));
  }

  thenTheGamesAre(...games: readonly GameProgress[]): void {
    expect(this.games).toEqual(games);
  }

  private async userIdOf(name: string): Promise<string> {
    let userId = this.userIds.get(name);
    if (userId === undefined) {
      userId = await storeUser(this.prisma, UserMother.player(name));
      this.userIds.set(name, userId);
    }
    return userId;
  }
}
