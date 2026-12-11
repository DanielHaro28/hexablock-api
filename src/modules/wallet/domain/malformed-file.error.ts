/**
 * A configuration file of the wallet (`economy.json` or `catalog.json`) without the expected shape, or with a value
 * the domain rejects. It never reaches HTTP: the files are part of the build, so it is a broken build, not a
 * player's problem (the app throws a `FormatException` for the same files).
 */
export class MalformedFileError extends Error {
  constructor(
    readonly file: 'economy' | 'catalog',
    reason: string,
  ) {
    super(`Malformed ${file} file: ${reason}`);
    this.name = 'MalformedFileError';
  }
}
