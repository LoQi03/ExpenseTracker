import { Injectable } from '@nestjs/common';
import { computeShares, shareOfItem, type HouseholdReportDto, type MonthlyReportDto } from '@expensetracker/shared';
import { HouseholdExpensesService } from '../household-expenses/household-expenses.service.js';
import { HouseholdsService } from '../households/households.service.js';
import { PersonalTransactionsService } from '../personal-transactions/personal-transactions.service.js';
import { UsersService } from '../users/users.service.js';

/** AD-8: a kimutatás számított, semmit nem tárol; más modulok adatát csak a service-eiken át olvassa (AD-1). */
@Injectable()
export class ReportsService {
  constructor(
    private readonly users: UsersService,
    private readonly households: HouseholdsService,
    private readonly householdExpenses: HouseholdExpensesService,
    private readonly personal: PersonalTransactionsService,
  ) {}

  async monthly(userId: string, month: string): Promise<MonthlyReportDto> {
    const [user, personal, myHouseholds] = await Promise.all([
      this.users.getById(userId),
      this.personal.sumForMonth(userId, month),
      this.households.listForUser(userId),
    ]);
    const expenses = await this.householdExpenses.listForMonth(
      myHouseholds.map((h) => h.id as string),
      month,
    );

    // Háztartásonként: az én részem (splitEvenly szerint) és a háztartás teljes kiadása.
    const households: HouseholdReportDto[] = myHouseholds.map((h) => {
      const own = expenses.filter((e) => e.householdId === h.id);
      return {
        householdId: h.id as string,
        name: h.name,
        myShareHuf: own.reduce((s, e) => s + e.items.reduce((si, item) => si + shareOfItem(item, userId), 0), 0),
        totalHuf: own.reduce((s, e) => s + e.totalHuf, 0),
      };
    });

    const regularIncomeHuf = user.monthlyIncomeHuf ?? 0;
    const otherIncomeHuf = personal.incomeHuf;
    const incomeHuf = regularIncomeHuf + otherIncomeHuf;
    const personalExpenseHuf = personal.expenseHuf;
    const householdShareHuf = households.reduce((s, h) => s + h.myShareHuf, 0);
    const totalExpenseHuf = personalExpenseHuf + householdShareHuf;
    const { personalPct, householdPct } = computeShares(personalExpenseHuf, householdShareHuf);

    return {
      month,
      regularIncomeHuf,
      otherIncomeHuf,
      incomeHuf,
      personalExpenseHuf,
      householdShareHuf,
      totalExpenseHuf,
      personalPct,
      householdPct,
      balanceHuf: incomeHuf - totalExpenseHuf,
      households,
    };
  }
}
