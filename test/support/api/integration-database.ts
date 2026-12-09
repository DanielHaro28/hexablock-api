import type { AppConfig } from '../../../src/common/config/app-config.js';
import type { NewUser } from '../../../src/modules/users/domain/user.js';
import type { Level } from '../../../src/prisma/generated/client.js';
import { PrismaService } from '../../../src/prisma/prisma.service.js';
import type { LevelJson } from '../mothers/level.mother.js';
import { truncateAll } from '../test-database.js';

/**
 * The PostgreSQL of one integration test file, shared by its Testing APIs (D-57, D-231): one connection to
 * DATABASE_URL, emptied at the start of every test so that no test depends on another (ESTRATEGIA-PRUEBAS §5).
 * Jest loads each test file on its own, so each file has its own connection.
 */
export class IntegrationDatabase {
  private static connection: PrismaService | undefined;

  /** The connection, with every table empty. */
  static async empty(): Promise<PrismaService> {
    IntegrationDatabase.connection ??= new PrismaService({
      databaseUrl: process.env.DATABASE_URL ?? '',
    } as AppConfig);
    await truncateAll(IntegrationDatabase.connection);
    return IntegrationDatabase.connection;
  }

  /** Closes the connection; the next `empty()` opens another one. */
  static async close(): Promise<void> {
    await IntegrationDatabase.connection?.$disconnect();
    IntegrationDatabase.connection = undefined;
  }
}

/** Registers an account straight in `users` and answers its id. */
export async function storeUser(prisma: PrismaService, user: NewUser): Promise<string> {
  return (await prisma.user.create({ data: user })).id;
}

/** Stores a level the way the publisher does: the columns come from the JSON, `change_seq` from the database. */
export function storeLevel(prisma: PrismaService, level: LevelJson): Promise<Level> {
  return prisma.level.create({
    data: {
      id: level['id'] as string,
      gameId: level['gameId'] as string,
      topology: level['topology'] as string,
      order: level['order'] as number,
      version: level['version'] as number,
      data: level as object,
    },
  });
}
