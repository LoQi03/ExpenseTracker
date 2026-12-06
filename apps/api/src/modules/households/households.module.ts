import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module.js';
import { HouseholdMemberGuard } from './household-member.guard.js';
import { Household, HouseholdSchema } from './household.schema.js';
import { HouseholdsController, MyHouseholdsController } from './households.controller.js';
import { HouseholdsService } from './households.service.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: Household.name, schema: HouseholdSchema }]), UsersModule],
  controllers: [MyHouseholdsController, HouseholdsController],
  providers: [HouseholdsService, HouseholdMemberGuard],
  exports: [HouseholdsService, HouseholdMemberGuard],
})
export class HouseholdsModule {}
