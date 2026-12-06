import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { householdRoles, type HouseholdRole } from '@expensetracker/shared';

@Schema({ _id: false })
export class HouseholdMember {
  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  /** Név-pillanatkép: kilépett tag tételeinél is megjelenik (AD-6). */
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true, enum: householdRoles })
  role: HouseholdRole;

  @Prop({ type: Date, required: true })
  joinedAt: Date;

  /** Kilépés vagy eltávolítás ideje; null = aktív tag. */
  @Prop({ type: Date, default: null })
  leftAt: Date | null;
}

@Schema({ collection: 'households', timestamps: true })
export class Household {
  @Prop({ type: String, required: true, trim: true })
  name: string;

  @Prop({ type: [SchemaFactory.createForClass(HouseholdMember)], default: [] })
  members: HouseholdMember[];

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export type HouseholdDocument = HydratedDocument<Household>;
export const HouseholdSchema = SchemaFactory.createForClass(Household);
HouseholdSchema.index({ 'members.userId': 1, deletedAt: 1 });
