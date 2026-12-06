import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HouseholdsModule } from '../households/households.module.js';
import { HouseholdExpense, HouseholdExpenseSchema } from './household-expense.schema.js';
import { HouseholdExpensesController } from './household-expenses.controller.js';
import { HouseholdExpensesService } from './household-expenses.service.js';

/** E03: háztartási kiadások. AD-1: a householdExpenses gyűjteményt csak ez a modul írja. */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: HouseholdExpense.name, schema: HouseholdExpenseSchema }]),
    HouseholdsModule,
  ],
  controllers: [HouseholdExpensesController],
  providers: [HouseholdExpensesService],
  exports: [HouseholdExpensesService],
})
export class HouseholdExpensesModule {}
