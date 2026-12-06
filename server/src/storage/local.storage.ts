import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { StorageService, UploadTarget } from './storage.service.js';

/** Development stand-in for GCS: uploads go to PUT /dev-storage/<key> on this API. */
export class LocalStorage implements StorageService {
  private readonly root: string;
  private readonly secret = Math.random().toString(36).slice(2);

  constructor(
    root: string,
    private readonly publicUrl: string,
  ) {
    this.root = resolve(root);
  }

  async createUploadUrl(
    key: string,
    contentType: string,
    maxBytes: number,
  ): Promise<UploadTarget> {
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    const url = `${this.publicUrl}/dev-storage/${encodeURIComponent(key)}?max=${maxBytes}&sig=${this.sign(key, maxBytes)}`;
    return {
      url,
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      expiresAt,
    };
  }

  verify(key: string, maxBytes: number, sig: string): boolean {
    const expected = Buffer.from(this.sign(key, maxBytes));
    const given = Buffer.from(sig);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  async write(key: string, data: Buffer): Promise<void> {
    const path = this.path(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }

  download(key: string): Promise<Buffer> {
    return readFile(this.path(key));
  }

  async exists(key: string): Promise<boolean> {
    return stat(this.path(key)).then(
      () => true,
      () => false,
    );
  }

  async delete(key: string): Promise<void> {
    await rm(this.path(key), { force: true });
  }

  private sign(key: string, maxBytes: number) {
    return createHmac('sha256', this.secret)
      .update(`${key}:${maxBytes}`)
      .digest('hex');
  }

  private path(key: string) {
    const path = resolve(this.root, key);
    if (!path.startsWith(this.root + sep))
      throw new Error('Invalid storage key');
    return path;
  }
}
