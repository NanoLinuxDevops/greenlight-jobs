import { Inject, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { AuthUser } from '../auth/auth.types.js';
import type { Database } from '../db/database.js';
import { resumes, users } from '../db/schema.js';
import { STORAGE, type StorageService } from '../storage/storage.service.js';

const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX = 10_000;

@Injectable()
export class UsersService {
  // Avoids a DB round trip per request for the firebase uid -> user id lookup.
  private readonly cache = new Map<
    string,
    { user: AuthUser; expires: number }
  >();

  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(STORAGE) private readonly storage: StorageService,
  ) {}

  async ensure(firebaseUid: string, email: string): Promise<AuthUser> {
    const cached = this.cache.get(firebaseUid);
    if (cached && cached.expires > Date.now() && cached.user.email === email)
      return cached.user;

    const [row] = await this.db
      .insert(users)
      .values({ firebaseUid, email })
      .onConflictDoUpdate({ target: users.firebaseUid, set: { email } })
      .returning({
        id: users.id,
        firebaseUid: users.firebaseUid,
        email: users.email,
      });

    if (this.cache.size >= CACHE_MAX)
      this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(firebaseUid, {
      user: row,
      expires: Date.now() + CACHE_TTL_MS,
    });
    return row;
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row;
  }

  /** Deletes all user data (rows cascade) and stored resume files. Required by Google Play. */
  async deleteAccount(user: AuthUser): Promise<void> {
    const files = await this.db
      .select({ key: resumes.objectKey })
      .from(resumes)
      .where(eq(resumes.userId, user.id));
    await this.db.delete(users).where(eq(users.id, user.id));
    this.cache.delete(user.firebaseUid);
    await Promise.all(files.map((f) => this.storage.delete(f.key)));
  }
}
