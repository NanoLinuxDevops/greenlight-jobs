import { Controller, Delete, Get, HttpCode } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators.js';
import { TokenVerifier } from '../auth/token-verifier.js';
import { UsersService } from './users.service.js';

@Controller('me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly verifier: TokenVerifier,
  ) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return { id: user.id, email: user.email };
  }

  @Delete()
  @HttpCode(204)
  async deleteAccount(@CurrentUser() user: AuthUser) {
    await this.users.deleteAccount(user);
    await this.verifier.deleteIdentity(user.firebaseUid);
  }
}
