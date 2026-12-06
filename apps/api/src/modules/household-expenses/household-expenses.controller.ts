import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import {
  householdExpenseSchema,
  monthSchema,
  todayInBudapest,
  type HouseholdExpenseDto,
  type Page,
} from '@expensetracker/shared';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../../common/decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import type { HouseholdDocument } from '../households/household.schema.js';
import { CurrentHousehold, HouseholdMemberGuard } from '../households/household-member.guard.js';
import { HouseholdExpensesService, type HouseholdExpenseInput } from './household-expenses.service.js';

const listQuerySchema = z.object({
  month: monthSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});
type ListQuery = z.output<typeof listQuerySchema>;

/** AD-3: minden végpont a háztartás alatt, tagsági guarddal (INV-1). */
@Controller('households/:householdId/expenses')
@UseGuards(HouseholdMemberGuard)
export class HouseholdExpensesController {
  constructor(private readonly expenses: HouseholdExpensesService) {}

  /** Havi lista, legújabb elöl; alapból az aktuális budapesti hónap. */
  @Get()
  list(
    @CurrentHousehold() h: HouseholdDocument,
    @Query(new ZodValidationPipe(listQuerySchema)) q: ListQuery,
  ): Promise<Page<HouseholdExpenseDto>> {
    const month = q.month ?? todayInBudapest().slice(0, 7);
    return this.expenses.list(h.id as string, month, q.page, q.pageSize);
  }

  @Get(':expenseId')
  get(@CurrentHousehold() h: HouseholdDocument, @Param('expenseId') expenseId: string): Promise<HouseholdExpenseDto> {
    return this.expenses.get(h.id as string, expenseId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @CurrentHousehold() h: HouseholdDocument,
    @Body(new ZodValidationPipe(householdExpenseSchema)) body: HouseholdExpenseInput,
  ): Promise<HouseholdExpenseDto> {
    return this.expenses.create(h, user.id, body);
  }

  @Put(':expenseId')
  update(
    @CurrentHousehold() h: HouseholdDocument,
    @Param('expenseId') expenseId: string,
    @Body(new ZodValidationPipe(householdExpenseSchema)) body: HouseholdExpenseInput,
  ): Promise<HouseholdExpenseDto> {
    return this.expenses.update(h, expenseId, body);
  }

  @Delete(':expenseId')
  @HttpCode(204)
  async remove(@CurrentHousehold() h: HouseholdDocument, @Param('expenseId') expenseId: string): Promise<void> {
    await this.expenses.softDelete(h.id as string, expenseId);
  }
}
