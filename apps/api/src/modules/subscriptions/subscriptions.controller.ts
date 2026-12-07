import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import { subscriptionSchema, type SubscriptionDto } from '@expensetracker/shared';
import { CurrentUser, type AuthUser } from '../../common/decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import type { HouseholdDocument } from '../households/household.schema.js';
import { CurrentHousehold, HouseholdMemberGuard } from '../households/household-member.guard.js';
import { SubscriptionsService, type SubscriptionInput } from './subscriptions.service.js';

/** AD-3: a háztartás alatt, tagsági guarddal (INV-1). */
@Controller('households/:householdId/subscriptions')
@UseGuards(HouseholdMemberGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  list(@CurrentHousehold() h: HouseholdDocument): Promise<SubscriptionDto[]> {
    return this.subscriptions.list(h.id as string);
  }

  @Get(':subscriptionId')
  get(@CurrentHousehold() h: HouseholdDocument, @Param('subscriptionId') id: string): Promise<SubscriptionDto> {
    return this.subscriptions.get(h.id as string, id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @CurrentHousehold() h: HouseholdDocument,
    @Body(new ZodValidationPipe(subscriptionSchema)) body: SubscriptionInput,
  ): Promise<SubscriptionDto> {
    return this.subscriptions.create(h, user.id, body);
  }

  @Put(':subscriptionId')
  update(
    @CurrentHousehold() h: HouseholdDocument,
    @Param('subscriptionId') id: string,
    @Body(new ZodValidationPipe(subscriptionSchema)) body: SubscriptionInput,
  ): Promise<SubscriptionDto> {
    return this.subscriptions.update(h, id, body);
  }

  @Delete(':subscriptionId')
  @HttpCode(204)
  async remove(@CurrentHousehold() h: HouseholdDocument, @Param('subscriptionId') id: string): Promise<void> {
    await this.subscriptions.softDelete(h.id as string, id);
  }
}
