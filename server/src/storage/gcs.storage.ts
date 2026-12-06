import { Storage } from '@google-cloud/storage';
import type { StorageService, UploadTarget } from './storage.service.js';

const URL_TTL_MS = 10 * 60_000;

/** Clients upload resumes straight to Cloud Storage with V4 signed URLs, so file bytes never hit the API. */
export class GcsStorage implements StorageService {
  private readonly bucket;

  constructor(bucketName: string) {
    this.bucket = new Storage().bucket(bucketName);
  }

  async createUploadUrl(
    key: string,
    contentType: string,
    maxBytes: number,
  ): Promise<UploadTarget> {
    const expires = Date.now() + URL_TTL_MS;
    const headers = {
      'Content-Type': contentType,
      'x-goog-content-length-range': `0,${maxBytes}`,
    };
    const [url] = await this.bucket.file(key).getSignedUrl({
      version: 'v4',
      action: 'write',
      expires,
      contentType,
      extensionHeaders: {
        'x-goog-content-length-range': headers['x-goog-content-length-range'],
      },
    });
    return {
      url,
      method: 'PUT',
      headers,
      expiresAt: new Date(expires).toISOString(),
    };
  }

  async download(key: string): Promise<Buffer> {
    const [data] = await this.bucket.file(key).download();
    return data;
  }

  async exists(key: string): Promise<boolean> {
    const [exists] = await this.bucket.file(key).exists();
    return exists;
  }

  async delete(key: string): Promise<void> {
    await this.bucket.file(key).delete({ ignoreNotFound: true });
  }
}
