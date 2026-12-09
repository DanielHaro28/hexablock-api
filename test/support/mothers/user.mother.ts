import type { Credentials } from '../../../src/modules/auth/application/login.use-case.js';
import type { RegisterInput } from '../../../src/modules/auth/application/register-user.use-case.js';
import type { AuthenticatedUser } from '../../../src/modules/auth/application/token-verifier.js';
import type { NewUser, Role } from '../../../src/modules/users/domain/user.js';

/**
 * Valid accounts and callers in one place (D-231, ESTRATEGIA-PRUEBAS §5.1): Ana, with a password that meets
 * the rules (D-52). A test names only the datum it cares about.
 */
export class UserMother {
  static readonly password = 'a long passphrase of mine';

  /** The data of an account, as it is registered. */
  static account({
    email = 'ana@example.com',
    password = UserMother.password,
    displayName = 'AnaP',
  }: Partial<RegisterInput> = {}): RegisterInput {
    return { email, password, displayName };
  }

  /** A second account, Luis, with its own email, password and display name. */
  static otherAccount(): RegisterInput {
    return {
      email: 'luis@example.com',
      password: 'another long passphrase',
      displayName: 'Luis',
    };
  }

  /** What a login sends: by default, the right credentials of `account()`. */
  static credentials({
    email = 'ana@example.com',
    password = UserMother.password,
  }: Partial<Credentials> = {}): Credentials {
    return { email, password };
  }

  /** A caller as a valid token says. */
  static caller({
    userId = 'user-1',
    role = 'USER',
  }: { userId?: string; role?: Role } = {}): AuthenticatedUser {
    return { userId, role };
  }

  /** An account as the repository stores it: the password already hashed (the hash is a stub). */
  static newUser({
    email = 'ana@example.com',
    passwordHash = '$argon2id$stub',
    displayName = 'AnaP',
  }: Partial<NewUser> = {}): NewUser {
    return { email, passwordHash, displayName };
  }

  /** The account of a player known by the public name, with an email made from it (`ana@example.com`). */
  static player(displayName: string): NewUser {
    return UserMother.newUser({ email: `${displayName.toLowerCase()}@example.com`, displayName });
  }
}
