import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class RefreshToken {
  @Prop({ type: String, required: true })
  hash: string;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ type: String, required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ type: String, required: true, trim: true })
  name: string;

  @Prop({ type: String, required: true })
  passwordHash: string;

  /** INV-2, AD-4: csak a felhasználó maga látja. Egész forint (INV-3). */
  @Prop({ type: Number, default: null })
  monthlyIncomeHuf: number | null;

  @Prop({ type: Number, default: 0 })
  failedLogins: number;

  @Prop({ type: Date, default: null })
  lockedUntil: Date | null;

  /** Jelszócserénél nő; a régebbi access tokenek érvényüket vesztik. */
  @Prop({ type: Number, default: 0 })
  tokenVersion: number;

  @Prop({ type: [SchemaFactory.createForClass(RefreshToken)], default: [] })
  refreshTokens: RefreshToken[];

  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
