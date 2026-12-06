import { Module } from '@nestjs/common';
import { HouseholdExpensesModule } from '../household-expenses/household-expenses.module.js';
import { HouseholdsModule } from '../households/households.module.js';
import { PersonalTransactionsModule } from '../personal-transactions/personal-transactions.module.js';
import { UsersModule } from '../users/users.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [HouseholdExpensesModule, HouseholdsModule, UsersModule, PersonalTransactionsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
