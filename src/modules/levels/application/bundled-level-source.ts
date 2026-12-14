import { InvalidLevelError, type FieldError } from '../../../common/domain/domain-error.js';

/** One file of the levels bundled in the app, as it was read: its path inside the copy and its parsed JSON. */
export interface BundledLevelFile {
  /** Relative to the root of the copy, with `/` (for example `hexa-fit/fit-hex-001.json`). */
  readonly path: string;
  /** Not trusted: the use case validates it with the rules of LVL-02. */
  readonly content: unknown;
}

// The errors of the seed never reach HTTP: their pointers are `<path>#<JSON Pointer>` so the log names the file.

/**
 * Port of the copy of the levels bundled in the app (D-61): `prisma/seed/levels/`, identical to
 * `hexablock-app/app/assets/levels/`. The file adapter lives in `infrastructure/`.
 */
export interface IBundledLevelSource {
  /**
   * Every file of the copy, in a stable order (by path).
   * @throws InvalidLevelError `invalid-json`, with the path of the file, when a file is not JSON.
   */
  load(): Promise<readonly BundledLevelFile[]>;
}

export const BundledLevelProblems = {
  invalidJson(path: string): InvalidLevelError {
    return new InvalidLevelError([{ pointer: `${path}#`, code: 'invalid-json' }]);
  },

  issues(error: unknown): readonly FieldError[] {
    return error instanceof InvalidLevelError ? error.errors : [];
  },
};
