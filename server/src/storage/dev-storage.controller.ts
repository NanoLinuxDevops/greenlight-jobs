import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Inject,
  Param,
  Put,
  Query,
  Req,
  HttpCode,
} from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../auth/decorators.js';
import { LocalStorage } from './local.storage.js';
import { STORAGE, type StorageService } from './storage.service.js';

/** Mimics a GCS signed-URL upload. Only registered when STORAGE_DRIVER=local outside production. */
@Controller('dev-storage')
export class DevStorageController {
  constructor(@Inject(STORAGE) private readonly storage: StorageService) {}

  @Public()
  @Put(':key')
  @HttpCode(200)
  async upload(
    @Param('key') key: string,
    @Query('max') max: string,
    @Query('sig') sig: string,
    @Req() req: Request,
  ) {
    const storage = this.storage as LocalStorage;
    const maxBytes = Number(max);
    if (!sig || !storage.verify(key, maxBytes, sig))
      throw new ForbiddenException('Bad signature');

    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > maxBytes) throw new BadRequestException('File too large');
      chunks.push(chunk);
    }
    await storage.write(key, Buffer.concat(chunks));
  }
}
