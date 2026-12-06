import { Body, Controller, Get, Patch } from '@nestjs/common';
import { updateProfileSchema, type UpdateProfileRequest, type UserDto } from '@expensetracker/shared';
import { CurrentUser, type AuthUser } from '../../common/decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { toUserDto, UsersService } from './users.service.js';

/** AD-4: a saját profil csak /me alatt érhető el, mindig az aktuális felhasználóra. */
@Controller('me/profile')
export class ProfileController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser): Promise<UserDto> {
    return toUserDto(await this.users.getById(user.id));
  }

  @Patch()
  async update(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileRequest,
  ): Promise<UserDto> {
    return toUserDto(await this.users.updateProfile(user.id, body));
  }
}
