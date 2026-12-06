import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import {
  monthSchema,
  personalTransactionSchema,
  todayInBudapest,
  type PersonalTransactionDto,
  type PersonalTransactionRequest,
} from '@expensetracker/shared';
import { CurrentUser, type AuthUser } from '../../common/decorators.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { PersonalTransactionsService, toPersonalTransactionDto } from './personal-transactions.service.js';

export interface PersonalTransactionListDto {
  month: string;
  items: PersonalTransactionDto[];
  incomeHuf: number;
  expenseHuf: number;
}

export const currentMonth = () => todayInBudapest().slice(0, 7);
export const optionalMonthPipe = new ZodValidationPipe(monthSchema.optional());

type ValidTransaction = Required<PersonalTransactionRequest>;

/** AD-4, INV-2: személyes tételek csak /me alatt, mindig az aktuális felhasználóra szűrve. */
@Controller('me/transactions')
export class PersonalTransactionsController {
  constructor(private readonly transactions: PersonalTransactionsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('month', optionalMonthPipe) month: string | undefined,
  ): Promise<PersonalTransactionListDto> {
    const m = month ?? currentMonth();
    const items = (await this.transactions.listForMonth(user.id, m)).map(toPersonalTransactionDto);
    const sum = (type: string) => items.filter((t) => t.type === type).reduce((s, t) => s + t.amountHuf, 0);
    return { month: m, items, incomeHuf: sum('income'), expenseHuf: sum('expense') };
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<PersonalTransactionDto> {
    return toPersonalTransactionDto(await this.transactions.getForUser(user.id, id));
  }

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(personalTransactionSchema)) body: ValidTransaction,
  ): Promise<PersonalTransactionDto> {
    return toPersonalTransactionDto(await this.transactions.create(user.id, body));
  }

  @Put(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(personalTransactionSchema)) body: ValidTransaction,
  ): Promise<PersonalTransactionDto> {
    return toPersonalTransactionDto(await this.transactions.update(user.id, id, body));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    await this.transactions.softDelete(user.id, id);
  }
}
