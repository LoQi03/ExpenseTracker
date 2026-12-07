import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HouseholdExpensesModule } from '../household-expenses/household-expenses.module.js';
import { HouseholdsModule } from '../households/households.module.js';
import { Subscription, SubscriptionSchema } from './subscription.schema.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';

/** Előfizetések (ismétlődő háztartási kiadások). AD-1: a subscriptions gyűjteményt csak ez a modul írja. */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: Subscription.name, schema: SubscriptionSchema }]),
    HouseholdsModule,
    HouseholdExpensesModule,
  ],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService],
})
export class SubscriptionsModule {}
