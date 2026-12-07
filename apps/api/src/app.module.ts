import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ProblemFilter } from './common/problem.filter.js';
import { ConfigModule } from './config/config.module.js';
import { ENV, type Env } from './config/env.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthController } from './modules/health/health.controller.js';
import { HouseholdExpensesModule } from './modules/household-expenses/household-expenses.module.js';
import { HouseholdsModule } from './modules/households/households.module.js';
import { InvitesModule } from './modules/invites/invites.module.js';
import { PersonalTransactionsModule } from './modules/personal-transactions/personal-transactions.module.js';
import { ReceiptScanModule } from './modules/receipt-scan/receipt-scan.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({ uri: env.MONGODB_URI }),
    }),
    UsersModule,
    AuthModule,
    HouseholdsModule,
    InvitesModule,
    HouseholdExpensesModule,
    PersonalTransactionsModule,
    ReceiptScanModule,
    ReportsModule,
    SubscriptionsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: ProblemFilter }],
})
export class AppModule {}
