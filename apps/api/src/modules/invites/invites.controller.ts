import { Controller, Delete, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { HouseholdDto, InviteDto, InvitePreviewDto } from '@expensetracker/shared';
import type { Request } from 'express';
import { CurrentUser, Public, type AuthUser } from '../../common/decorators.js';
import type { HouseholdDocument } from '../households/household.schema.js';
import {
  CurrentHousehold,
  HouseholdMemberGuard,
  HouseholdRoleRequired,
} from '../households/household-member.guard.js';
import { InvitesService } from './invites.service.js';

/** A háztartás meghívóinak kezelése: csak tulajdonos (AD-3). */
@Controller('households/:householdId/invites')
@UseGuards(HouseholdMemberGuard)
@HouseholdRoleRequired('owner')
export class HouseholdInvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @CurrentHousehold() h: HouseholdDocument,
    @Req() req: Request,
  ): Promise<InviteDto> {
    return this.invites.create(h, user.id, requestOrigin(req));
  }

  @Get()
  list(@CurrentHousehold() h: HouseholdDocument): Promise<InviteDto[]> {
    return this.invites.listActive(h);
  }

  @Delete(':inviteId')
  @HttpCode(204)
  revoke(@CurrentHousehold() h: HouseholdDocument, @Param('inviteId') inviteId: string): Promise<void> {
    return this.invites.revoke(h, inviteId);
  }
}

/** A link megnyitása és elfogadása (AD-5). */
@Controller('invites')
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  /** Bejelentkezés nélkül is: a meghívó oldal ebből mutatja a háztartás nevét. */
  @Get(':token')
  @Public()
  preview(@Param('token') token: string): Promise<InvitePreviewDto> {
    return this.invites.preview(token);
  }

  @Post(':token/accept')
  @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @Param('token') token: string): Promise<HouseholdDto> {
    return this.invites.accept(token, user.id);
  }
}

/** PUBLIC_APP_URL hiányában: a böngésző Origin fejléce, végső esetben a kérés hostja. */
function requestOrigin(req: Request): string {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin !== 'null') return origin;
  return `${req.protocol}://${req.get('host') ?? 'localhost'}`;
}
