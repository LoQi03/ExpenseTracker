import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

/** AD-5: a token maga sosem kerül az adatbázisba, csak az SHA-256 hash-e. */
@Schema({ collection: 'invites', timestamps: true })
export class Invite {
  @Prop({ type: Types.ObjectId, required: true })
  householdId: Types.ObjectId;

  @Prop({ type: String, required: true, unique: true })
  tokenHash: string;

  @Prop({ type: Date, required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  @Prop({ type: Types.ObjectId, required: true })
  createdBy: Types.ObjectId;

  /** Hányan csatlakoztak vele (a link lejáratig többször használható). */
  @Prop({ type: Number, default: 0 })
  uses: number;

  createdAt: Date;
  updatedAt: Date;
}

export type InviteDocument = HydratedDocument<Invite>;
export const InviteSchema = SchemaFactory.createForClass(Invite);
InviteSchema.index({ householdId: 1, revokedAt: 1, expiresAt: 1 });
