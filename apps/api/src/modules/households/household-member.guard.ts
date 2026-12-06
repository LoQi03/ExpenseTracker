import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { HouseholdRole } from '@expensetracker/shared';
import type { Request } from 'express';
import type { AuthUser } from '../../common/decorators.js';
import { ProblemException } from '../../common/problem.js';
import type { HouseholdDocument } from './household.schema.js';
import { HouseholdsService, memberOf } from './households.service.js';

export const HOUSEHOLD_ROLE = 'householdRole';
/** Csak az adott szerepű tag hívhatja (pl. tulajdonos: meghívó, tag eltávolítása, törlés). */
export const HouseholdRoleRequired = (role: HouseholdRole) => SetMetadata(HOUSEHOLD_ROLE, role);

type HouseholdRequest = Request & { user?: AuthUser; household?: HouseholdDocument };

/**
 * AD-3, INV-1: minden `/households/:householdId/...` végpont előtt betölti a háztartást,
 * és 403-at ad, ha a felhasználó nem aktív tagja. Nem létező háztartásnál 404.
 */
@Injectable()
export class HouseholdMemberGuard implements CanActivate {
  constructor(
    private readonly households: HouseholdsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<HouseholdRequest>();
    const id = req.params['householdId'];
    const user = req.user;
    if (!user || typeof id !== 'string') throw new ProblemException(HttpStatus.UNAUTHORIZED, 'Bejelentkezés szükséges');
    const household = await this.households.findById(id);
    if (!household) throw new ProblemException(HttpStatus.NOT_FOUND, 'A háztartás nem található');
    const member = memberOf(household, user.id);
    if (!member) throw new ProblemException(HttpStatus.FORBIDDEN, 'Nem vagy tagja ennek a háztartásnak');
    const required = this.reflector.getAllAndOverride<HouseholdRole | undefined>(HOUSEHOLD_ROLE, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (required === 'owner' && member.role !== 'owner') {
      throw new ProblemException(HttpStatus.FORBIDDEN, 'Ehhez tulajdonosi jog kell');
    }
    req.household = household;
    return true;
  }
}

/** A guard által betöltött háztartás. */
export const CurrentHousehold = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): HouseholdDocument =>
    ctx.switchToHttp().getRequest<HouseholdRequest>().household!,
);
