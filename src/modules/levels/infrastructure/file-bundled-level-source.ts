import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { InvalidLevelError } from '../../../common/domain/domain-error.js';
import type { BundledLevelFile, IBundledLevelSource } from '../application/bundled-level-source.js';

/**
 * Adapter of `IBundledLevelSource`: the `.json` files under a folder (`prisma/seed/levels/`, copied next to the
 * code in the image), in every subfolder, ordered by path so every run publishes in the same order.
 */
export class FileBundledLevelSource implements IBundledLevelSource {
  constructor(private readonly root: string) {}

  async load(): Promise<readonly BundledLevelFile[]> {
    const entries = await readdir(this.root, { recursive: true, withFileTypes: true });
    const paths = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => relative(this.root, join(entry.parentPath, entry.name)))
      .map((path) => path.split(/[\\/]/).join('/'))
      .sort();

    return Promise.all(paths.map(async (path) => ({ path, content: await this.read(path) })));
  }

  private async read(path: string): Promise<unknown> {
    const text = await readFile(join(this.root, ...path.split('/')), 'utf8');
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new InvalidLevelError([{ pointer: `${path}#`, code: 'invalid-json' }]);
    }
  }
}
