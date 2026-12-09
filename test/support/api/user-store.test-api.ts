import { expect } from '@jest/globals';
import type { NewUser, User, UserCredentials } from '../../../src/modules/users/domain/user.js';
import { PrismaUserRepository } from '../../../src/modules/users/infrastructure/prisma-user-repository.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { IntegrationDatabase } from './integration-database.js';

/**
 * The accounts stored in PostgreSQL through `PrismaUserRepository`, as a test sees it (API-01, D-231,
 * ESTRATEGIA-PRUEBAS §5.1).
 *
 * `start()` empties the database; `given…` registers accounts before the action and returns this API so the calls
 * chain; a single `when…` creates an account or looks up credentials; `then…` checks the answer, the error and the
 * rows. It hides the connection and the construction of the repository.
 */
export class UserStoreTestApi {
  private readonly repository: PrismaUserRepository;
  private readonly accounts: NewUser[] = [];
  private readonly stored: User[] = [];
  private created: User | undefined;
  private results: PromiseSettledResult<User>[] = [];
  private found: UserCredentials | undefined;
  private error: unknown;

  private constructor(private readonly prisma: PrismaService) {
    this.repository = new PrismaUserRepository(prisma);
  }

  /** A new API over an empty database. */
  static async start(): Promise<UserStoreTestApi> {
    return new UserStoreTestApi(await IntegrationDatabase.empty());
  }

  static close(): Promise<void> {
    return IntegrationDatabase.close();
  }

  /** An account registered through the repository before the action. */
  givenTheAccount(account: NewUser): this {
    this.accounts.push(account);
    return this;
  }

  async whenTheAccountIsCreated(account: NewUser): Promise<void> {
    await this.arrange();
    try {
      this.created = await this.repository.create(account);
    } catch (error) {
      this.error = error;
    }
  }

  /** Two requests create these accounts at the same time. */
  async whenTwoAccountsAreCreatedAtOnce(first: NewUser, second: NewUser): Promise<void> {
    await this.arrange();
    this.results = await Promise.allSettled([
      this.repository.create(first),
      this.repository.create(second),
    ]);
  }

  async whenTheCredentialsAreLookedUpBy(email: string): Promise<void> {
    await this.arrange();
    this.found = await this.repository.findCredentialsByEmail(email);
  }

  /** The created user has a generated id and these fields. */
  thenTheCreatedUserIs(user: Omit<User, 'id'>): void {
    expect(this.created).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown as string,
      ...user,
    });
  }

  /** The row of the created user keeps the hash it was given and the role. */
  async thenTheStoredAccountHas(passwordHash: string, role: User['role']): Promise<void> {
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: this.created?.id ?? '' } });
    expect(row.passwordHash).toBe(passwordHash);
    expect(row.role).toBe(role);
  }

  thenItIsRejectedWith(type: abstract new (...args: never[]) => Error): void {
    expect(this.error).toBeInstanceOf(type);
  }

  thenTheErrorCodeIs(code: string): void {
    expect(this.error).toMatchObject({ code });
  }

  thenOnlyOneWasCreated(): void {
    expect(this.results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  }

  thenTheOtherIsRejectedWithTheCode(code: string): void {
    const rejected = this.results.find((result) => result.status === 'rejected');
    expect(rejected).toMatchObject({ reason: { code } });
  }

  async thenTheNumberOfStoredAccountsIs(count: number): Promise<void> {
    expect(await this.prisma.user.count()).toBe(count);
  }

  /** The credentials found, with the id of the account the `given…` registered. */
  thenTheCredentialsFoundAre(credentials: Omit<UserCredentials, 'id'>): void {
    expect(this.found).toEqual({ id: this.stored[0]?.id, ...credentials });
  }

  thenNothingIsFound(): void {
    expect(this.found).toBeUndefined();
  }

  private async arrange(): Promise<void> {
    for (const account of this.accounts.splice(0)) {
      this.stored.push(await this.repository.create(account));
    }
  }
}
