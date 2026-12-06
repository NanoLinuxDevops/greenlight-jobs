import { Global, Module, type DynamicModule } from '@nestjs/common';
import { loadEnv, ENV, type Env } from '../config/env.js';
import { DevStorageController } from './dev-storage.controller.js';
import { GcsStorage } from './gcs.storage.js';
import { LocalStorage } from './local.storage.js';
import { STORAGE } from './storage.service.js';

@Global()
@Module({})
export class StorageModule {
  static register(): DynamicModule {
    const env = loadEnv();
    const local =
      env.STORAGE_DRIVER === 'local' && env.NODE_ENV !== 'production';
    return {
      module: StorageModule,
      controllers: local ? [DevStorageController] : [],
      providers: [
        {
          provide: STORAGE,
          inject: [ENV],
          useFactory: (e: Env) =>
            e.STORAGE_DRIVER === 'gcs'
              ? new GcsStorage(e.RESUME_BUCKET!)
              : new LocalStorage(e.LOCAL_STORAGE_DIR, e.PUBLIC_API_URL),
        },
      ],
      exports: [STORAGE],
    };
  }
}
