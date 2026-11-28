import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';

// One file per scoped conversation; atomic replacement avoids corrupt histories.
export class SessionStore {
  constructor(directory) { this.directory = directory; this.locks = new Map(); }
  key(source, conversationId) { return createHash('sha256').update(JSON.stringify([source, conversationId])).digest('hex'); }
  async read(key) {
    try { return JSON.parse(await readFile(join(this.directory, `${key}.json`), 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }
  async write(key, value) {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const path = join(this.directory, `${key}.json`);
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
    await rename(temporary, path);
  }
  async locked(key, task) {
    const previous = this.locks.get(key) || Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    this.locks.set(key, next);
    try { return await next; }
    finally { if (this.locks.get(key) === next) this.locks.delete(key); }
  }
}
