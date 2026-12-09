import type { Credentials } from '../../../src/modules/auth/application/login.use-case.js';
import type { RegisterInput } from '../../../src/modules/auth/application/register-user.use-case.js';
import type { AuthenticatedUser } from '../../../src/modules/auth/application/token-verifier.js';
import type { Role } from '../../../src/modules/users/domain/user.js';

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
}
