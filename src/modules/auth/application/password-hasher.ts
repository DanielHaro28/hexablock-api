/** Port of the password hashing (ARQ-03-API §3). The adapter uses argon2id (SEC-WEB-04). */
export interface IPasswordHasher {
  /** A salted hash that includes its own parameters. The password is never stored or logged. */
  hash(password: string): Promise<string>;

  /** True when `password` is the one that produced `hash`. A malformed hash is `false`, never an error. */
  verify(hash: string, password: string): Promise<boolean>;

  /**
   * Runs the same verification work against a dummy hash belonging to nobody (SEC-API-02), so login attempts
   * for unknown emails take the same time without exposing `node:crypto` in the application layer.
   */
  verifyDummy(password: string): Promise<void>;
}
