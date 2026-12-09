import { expect } from '@jest/globals';
import {
  ConflictError,
  InvalidCredentialsError,
  ValidationError,
} from '../../../src/common/domain/domain-error.js';
import type { AuthResult } from '../../../src/modules/auth/application/auth-result.js';
import {
  type Credentials,
  LoginUseCase,
} from '../../../src/modules/auth/application/login.use-case.js';
import {
  type RegisterInput,
  RegisterUserUseCase,
} from '../../../src/modules/auth/application/register-user.use-case.js';
import type { Role } from '../../../src/modules/users/domain/user.js';
import { FakePasswordHasher, FakeTokenIssuer, InMemoryUserRepository } from '../fake-auth-ports.js';

/** What a login that ran before the one of the test left: its error and how many hashes it checked. */
interface EarlierLogin {
  readonly error: unknown;
  readonly hashChecks: number;
}

/**
 * Registering and logging in, as a test sees them (API-01, API-02, D-231, ESTRATEGIA-PRUEBAS §5.1).
 *
 * `given…` stores the accounts that already exist and the logins that ran before, and returns this API so the
 * calls chain; a single `when…` registers or logs in; `then…` checks what is visible from outside: the session
 * answered, the error, the stored account and the tokens issued. The ports are in-memory fakes (D-56): the hash
 * is readable and a token is `token-for-<user id>`.
 */
export class AuthTestApi {
  private readonly users = new InMemoryUserRepository();
  private readonly hasher = new FakePasswordHasher();
  private readonly tokens = new FakeTokenIssuer();
  private readonly login = new LoginUseCase(this.users, this.hasher, this.tokens);
  private readonly register = new RegisterUserUseCase(this.users, this.hasher, this.tokens);
  private readonly pendingLogins: Credentials[] = [];
  private readonly earlierLogins: EarlierLogin[] = [];
  private answer: AuthResult | undefined;
  private error: unknown;
  private hashChecks = 0;

  /** An account stored as registering stores it: the e-mail in lower case and the hash of the password. */
  givenAnAccount(account: RegisterInput): this {
    this.users.add({
      email: account.email.toLowerCase(),
      passwordHash: FakePasswordHasher.hashOf(account.password),
      displayName: account.displayName,
    });
    return this;
  }

  /** A login that runs, and fails or not, before the one of the `when…`. */
  givenAnEarlierLoginWith(credentials: Credentials): this {
    this.pendingLogins.push(credentials);
    return this;
  }

  async whenTheyLogIn(credentials: Credentials): Promise<void> {
    for (const earlier of this.pendingLogins) {
      const before = this.hasher.verified.length;
      const error = await this.login.execute(earlier).then(
        () => undefined,
        (caught: unknown) => caught,
      );
      this.earlierLogins.push({ error, hashChecks: this.hasher.verified.length - before });
    }
    const before = this.hasher.verified.length;
    await this.run(this.login.execute(credentials));
    this.hashChecks = this.hasher.verified.length - before;
  }

  async whenTheyRegister(account: RegisterInput): Promise<void> {
    await this.run(this.register.execute(account));
  }

  /** The whole session: the token of the account with that name, how long it lasts and the name. */
  thenTheyGetTheSessionOf(displayName: string): void {
    expect(this.error).toBeUndefined();
    expect(this.answer).toEqual({
      accessToken: FakeTokenIssuer.tokenFor(this.idOf(displayName)),
      expiresIn: FakeTokenIssuer.expiresIn,
      displayName,
    });
  }

  thenTheSessionIsFor(displayName: string): void {
    expect(this.answer?.displayName).toBe(displayName);
  }

  thenOnlyOneTokenWasIssued(displayName: string, role: Role): void {
    expect(this.tokens.issuedFor).toEqual([{ userId: this.idOf(displayName), role }]);
  }

  thenNoTokenWasIssued(): void {
    expect(this.tokens.issuedFor).toEqual([]);
  }

  thenTheLoginFailsWithInvalidCredentials(): void {
    expect(this.error).toBeInstanceOf(InvalidCredentialsError);
  }

  /** The same code and message as the error of the earlier login with a wrong password (SEC-API-02). */
  thenTheErrorIsTheSameAsTheEarlierOne(): void {
    const earlier = this.earlierLogins[0]?.error as InvalidCredentialsError;
    const error = this.error as InvalidCredentialsError;
    expect(error).toBeInstanceOf(InvalidCredentialsError);
    expect(error.code).toBe(earlier.code);
    expect(error.message).toBe(earlier.message);
  }

  /** The earlier login and the one of the `when…` each checked one hash. */
  thenEachLoginCheckedOneHash(): void {
    expect(this.earlierLogins[0]?.hashChecks).toBe(1);
    expect(this.hashChecks).toBe(1);
  }

  thenThePasswordWasNotCheckedAgainstTheHashOfAnAccount(): void {
    expect(this.hasher.verified[0]?.hash).not.toBe(this.users.stored[0]?.passwordHash);
  }

  thenThereAreAccounts(count: number): void {
    expect(this.users.stored).toHaveLength(count);
  }

  thenTheAccountHasTheRole(role: Role): void {
    expect(this.users.stored[0]?.role).toBe(role);
  }

  thenTheAccountHasTheEmail(email: string): void {
    expect(this.users.stored[0]?.email).toBe(email);
  }

  /** The password was hashed once and only its hash was stored. */
  thenOnlyTheHashOfThePasswordIsStored(password: string): void {
    expect(this.hasher.hashed).toEqual([password]);
    expect(this.users.stored[0]?.passwordHash).not.toBe(password);
    expect(JSON.stringify(this.users.stored)).not.toContain(password);
  }

  thenNothingWasHashedNorStored(): void {
    expect(this.hasher.hashed).toEqual([]);
    expect(this.users.stored).toEqual([]);
  }

  thenItFailsWithAConflict(): void {
    expect(this.error).toBeInstanceOf(ConflictError);
  }

  thenTheErrorHasTheCode(code: string): void {
    expect(this.error).toMatchObject({ code });
  }

  thenThePasswordIsRejectedWith(code: string): void {
    expect(this.error).toBeInstanceOf(ValidationError);
    expect(this.error).toMatchObject({ errors: [{ pointer: '/password', code }] });
  }

  thenTheErrorDoesNotShow(secret: string): void {
    expect(JSON.stringify(this.error)).not.toContain(secret);
  }

  private idOf(displayName: string): string {
    const user = this.users.stored.find((stored) => stored.displayName === displayName);
    if (user === undefined) throw new Error(`There is no account named ${displayName}`);
    return user.id;
  }

  private async run(attempt: Promise<AuthResult>): Promise<void> {
    try {
      this.answer = await attempt;
    } catch (error) {
      this.error = error;
    }
  }
}
