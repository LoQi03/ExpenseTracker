import { Controller, Get, Query } from '@nestjs/common';
import type { MonthlyReportDto } from '@expensetracker/shared';
import { CurrentUser, type AuthUser } from '../../common/decorators.js';
import { currentMonth, optionalMonthPipe } from '../personal-transactions/personal-transactions.controller.js';
import { ReportsService } from './reports.service.js';

/** AD-4, AD-8: a saját havi kimutatás, csak /me alatt. */
@Controller('me/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('monthly')
  monthly(
    @CurrentUser() user: AuthUser,
    @Query('month', optionalMonthPipe) month: string | undefined,
  ): Promise<MonthlyReportDto> {
    return this.reports.monthly(user.id, month ?? currentMonth());
  }
}
