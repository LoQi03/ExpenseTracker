import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  createHouseholdSchema,
  updateHouseholdSchema,
  updateMemberSchema,
  type CreateHouseholdRequest,
  type HouseholdDto,
  type UpdateHouseholdRequest,
  type UpdateMemberRequest,
} from '@expensetracker/shared';
import { HttpStatus } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../../common/decorators.js';
import { ProblemException } from '../../common/problem.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { UsersService } from '../users/users.service.js';
import type { HouseholdDocument } from './household.schema.js';
import {
  CurrentHousehold,
  HouseholdMemberGuard,
  HouseholdRoleRequired,
} from './household-member.guard.js';
import { HouseholdsService, memberOf, toHouseholdDto } from './households.service.js';

/** Háztartásaim (AD-3: a saját lista /me alatt). */
@Controller('me/households')
export class MyHouseholdsController {
  constructor(private readonly households: HouseholdsService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<HouseholdDto[]> {
    return (await this.households.listForUser(user.id)).map((h) => toHouseholdDto(h, user.id));
  }
}

@Controller('households')
export class HouseholdsController {
  constructor(
    private readonly households: HouseholdsService,
    private readonly users: UsersService,
  ) {}

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createHouseholdSchema)) body: CreateHouseholdRequest,
  ): Promise<HouseholdDto> {
    const me = await this.users.getById(user.id);
    return toHouseholdDto(await this.households.create(body.name, { id: user.id, name: me.name }), user.id);
  }

  @Get(':householdId')
  @UseGuards(HouseholdMemberGuard)
  get(@CurrentUser() user: AuthUser, @CurrentHousehold() h: HouseholdDocument): HouseholdDto {
    return toHouseholdDto(h, user.id);
  }

  @Patch(':householdId')
  @UseGuards(HouseholdMemberGuard)
  @HouseholdRoleRequired('owner')
  async rename(
    @CurrentUser() user: AuthUser,
    @CurrentHousehold() h: HouseholdDocument,
    @Body(new ZodValidationPipe(updateHouseholdSchema)) body: UpdateHouseholdRequest,
  ): Promise<HouseholdDto> {
    return toHouseholdDto(await this.households.rename(h, body.name), user.id);
  }

  @Delete(':householdId')
  @HttpCode(204)
  @UseGuards(HouseholdMemberGuard)
  @HouseholdRoleRequired('owner')
  async remove(@CurrentHousehold() h: HouseholdDocument): Promise<void> {
    await this.households.softDelete(h);
  }

  /** Kilépés (saját magát) vagy tag eltávolítása (csak tulajdonos). */
  @Delete(':householdId/members/:userId')
  @UseGuards(HouseholdMemberGuard)
  async removeMember(
    @CurrentUser() user: AuthUser,
    @CurrentHousehold() h: HouseholdDocument,
    @Param('userId') userId: string,
  ): Promise<HouseholdDto> {
    if (userId !== user.id && memberOf(h, user.id)?.role !== 'owner') {
      throw new ProblemException(HttpStatus.FORBIDDEN, 'Ehhez tulajdonosi jog kell');
    }
    return toHouseholdDto(await this.households.removeMember(h, userId), user.id);
  }

  @Patch(':householdId/members/:userId')
  @UseGuards(HouseholdMemberGuard)
  @HouseholdRoleRequired('owner')
  async updateMember(
    @CurrentUser() user: AuthUser,
    @CurrentHousehold() h: HouseholdDocument,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(updateMemberSchema)) body: UpdateMemberRequest,
  ): Promise<HouseholdDto> {
    return toHouseholdDto(await this.households.setRole(h, userId, body.role), user.id);
  }
}
