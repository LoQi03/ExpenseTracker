import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class ExpenseItem {
  @Prop({ type: String, required: true, trim: true })
  name: string;

  @Prop({ type: Number, required: true, default: 1 })
  quantity: number;

  /** A tétel ára összesen, egész forint (INV-3). */
  @Prop({ type: Number, required: true })
  totalHuf: number;

  /** Ki vette (AD-6): aktuális vagy korábbi tagok, sorrendben (a maradék forint elöl állókhoz kerül). */
  @Prop({ type: [Types.ObjectId], required: true })
  purchasedBy: Types.ObjectId[];
}

@Schema({ collection: 'householdExpenses', timestamps: true })
export class HouseholdExpense {
  @Prop({ type: Types.ObjectId, required: true })
  householdId: Types.ObjectId;

  /** Naptári nap `YYYY-MM-DD` (Europe/Budapest), így a hónap szűrés sima szöveg-összehasonlítás. */
  @Prop({ type: String, required: true })
  date: string;

  @Prop({ type: String, default: '' })
  store: string;

  @Prop({ type: String, default: '' })
  note: string;

  @Prop({ type: [SchemaFactory.createForClass(ExpenseItem)], default: [] })
  items: ExpenseItem[];

  /** Mindig a tételek összege, a service számolja (AD-6). */
  @Prop({ type: Number, required: true })
  totalHuf: number;

  @Prop({ type: Types.ObjectId, required: true })
  createdBy: Types.ObjectId;

  /** Ha egy előfizetés rögzítette automatikusan: annak azonosítója (lásd subscriptions modul). */
  @Prop({ type: Types.ObjectId, default: null })
  subscriptionId: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export type HouseholdExpenseDocument = HydratedDocument<HouseholdExpense>;
export const HouseholdExpenseSchema = SchemaFactory.createForClass(HouseholdExpense);
HouseholdExpenseSchema.index({ householdId: 1, date: -1 });
// Egy előfizetés egy fizetési napja legfeljebb egyszer kerül rögzítésre (törölt kiadásnál sem újra).
HouseholdExpenseSchema.index(
  { subscriptionId: 1, date: 1 },
  { unique: true, partialFilterExpression: { subscriptionId: { $type: 'objectId' } } },
);
