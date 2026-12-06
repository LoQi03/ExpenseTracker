import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { transactionTypes, type TransactionType } from '@expensetracker/shared';

/** AD-4: személyes bevétel / kiadás, csak a tulajdonosa látja. */
@Schema({ collection: 'personalTransactions', timestamps: true })
export class PersonalTransaction {
  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ type: String, required: true, enum: transactionTypes })
  type: TransactionType;

  /** Naptári nap `YYYY-MM-DD` (Europe/Budapest). */
  @Prop({ type: String, required: true })
  date: string;

  @Prop({ type: String, required: true, trim: true })
  title: string;

  /** Egész forint (INV-3). */
  @Prop({ type: Number, required: true })
  amountHuf: number;

  @Prop({ type: String, default: '' })
  note: string;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export type PersonalTransactionDocument = HydratedDocument<PersonalTransaction>;
export const PersonalTransactionSchema = SchemaFactory.createForClass(PersonalTransaction);
PersonalTransactionSchema.index({ userId: 1, deletedAt: 1, date: -1 });
