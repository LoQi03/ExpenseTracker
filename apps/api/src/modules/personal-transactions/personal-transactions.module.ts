import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PersonalTransaction, PersonalTransactionSchema } from './personal-transaction.schema.js';
import { PersonalTransactionsController } from './personal-transactions.controller.js';
import { PersonalTransactionsService } from './personal-transactions.service.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: PersonalTransaction.name, schema: PersonalTransactionSchema }])],
  controllers: [PersonalTransactionsController],
  providers: [PersonalTransactionsService],
  exports: [PersonalTransactionsService],
})
export class PersonalTransactionsModule {}
