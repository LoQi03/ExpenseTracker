import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

/**
 * AD-7 költségkorlát számlálói. Az `_id` a kulcs:
 * `day:<userId>:<YYYY-MM-DD>` (felhasználónként, budapesti nap) vagy `month:<YYYY-MM>` (globális).
 */
@Schema({ collection: 'receiptScanUsage', versionKey: false })
export class ReceiptScanUsage {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Number, default: 0 })
  count: number;

  /** TTL: a régi számlálók maguktól törlődnek. */
  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

export type ReceiptScanUsageDocument = HydratedDocument<ReceiptScanUsage>;
export const ReceiptScanUsageSchema = SchemaFactory.createForClass(ReceiptScanUsage);
ReceiptScanUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
