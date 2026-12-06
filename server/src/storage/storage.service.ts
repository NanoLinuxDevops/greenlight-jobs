export const STORAGE = Symbol('STORAGE');

export interface UploadTarget {
  url: string;
  method: 'PUT';
  /** Headers the client must send with the upload, exactly as given. */
  headers: Record<string, string>;
  expiresAt: string;
}

export interface StorageService {
  createUploadUrl(
    key: string,
    contentType: string,
    maxBytes: number,
  ): Promise<UploadTarget>;
  download(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}
