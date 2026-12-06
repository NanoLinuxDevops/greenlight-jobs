import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators.js';
import {
  MAX_RESUME_BYTES,
  ResumesService,
  toResumeDto,
} from './resumes.service.js';
import { RESUME_TYPES, type ResumeContentType } from './text-extraction.js';

const createUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(
    Object.keys(RESUME_TYPES) as [ResumeContentType, ...ResumeContentType[]],
  ),
  sizeBytes: z.number().int().positive().max(MAX_RESUME_BYTES),
});

@Controller('resumes')
export class ResumesController {
  constructor(private readonly resumes: ResumesService) {}

  /** Step 1: returns a short-lived URL the client PUTs the file to. */
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createUploadSchema })
    body: z.infer<typeof createUploadSchema>,
  ) {
    return this.resumes.createUpload(user.id, body);
  }

  @Get('current')
  async current(@CurrentUser() user: AuthUser) {
    const resume = await this.resumes.latest(user.id);
    if (!resume) throw new NotFoundException('No resume uploaded');
    return toResumeDto(resume);
  }

  /** Step 2: after the upload succeeds; starts parsing. Poll GET /resumes/:id until status is "parsed". */
  @Post(':id/complete')
  complete(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.resumes.complete(user.id, id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.resumes.get(user.id, id);
  }
}
