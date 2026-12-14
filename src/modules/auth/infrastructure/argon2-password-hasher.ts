import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';
import type { IPasswordHasher } from '../application/password-hasher.js';

/**
 * Adapter of `IPasswordHasher`: argon2id with the second recommended setting of the OWASP Password Storage Cheat
 * Sheet (19 MiB of memory, 2 passes, 1 lane). The library adds a random salt and writes the parameters in the
 * hash, so they can be raised later without breaking the stored ones (SEC-WEB-04).
 */
@Injectable()
export class Argon2PasswordHasher implements IPasswordHasher {
  /** A hash made by the same hasher (same cost) of a random password; created once, on first dummy check. */
  private dummyHash: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return hash(password, { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      // A hash that cannot be read (corrupt data) is a failed check, not a server error.
      return false;
    }
  }

  async verifyDummy(password: string): Promise<void> {
    this.dummyHash ??= this.hash(randomUUID()).catch((error: unknown) => {
      this.dummyHash = undefined;
      throw error;
    });
    await this.verify(await this.dummyHash, password);
  }
}
