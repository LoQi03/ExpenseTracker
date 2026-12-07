import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

/** Ismétlődő háztartási kiadás (előfizetés). Az esedékes alkalmakat a service rögzíti kiadásként. */
@Schema({ collection: 'subscriptions', timestamps: true })
export class Subscription {
  @Prop({ type: Types.ObjectId, required: true })
  householdId: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  name: string;

  /** Egy alkalom összege, egész forint (INV-3). */
  @Prop({ type: Number, required: true })
  amountHuf: number;

  /** Hány havonta (1 = havonta, 12 = évente). */
  @Prop({ type: Number, required: true, default: 1 })
  intervalMonths: number;

  /** `YYYY-MM-DD`, az első fizetés napja. */
  @Prop({ type: String, required: true })
  startDate: string;

  /** `YYYY-MM-DD`, az utolsó lehetséges fizetés napja; null = határozatlan. */
  @Prop({ type: String, default: null })
  endDate: string | null;

  /** Kik között oszlik (AD-6), sorrendben. */
  @Prop({ type: [Types.ObjectId], required: true })
  sharedBy: Types.ObjectId[];

  @Prop({ type: String, default: '' })
  note: string;

  /** Az utolsó már rögzített fizetési nap; null = még egy sem. */
  @Prop({ type: String, default: null })
  generatedThrough: string | null;

  /** A következő rögzítendő fizetési nap (gyors szűréshez); null = lejárt. */
  @Prop({ type: String, default: null })
  nextDueDate: string | null;

  @Prop({ type: Types.ObjectId, required: true })
  createdBy: Types.ObjectId;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export type SubscriptionDocument = HydratedDocument<Subscription>;
export const SubscriptionSchema = SchemaFactory.createForClass(Subscription);
SubscriptionSchema.index({ householdId: 1, deletedAt: 1, nextDueDate: 1 });
