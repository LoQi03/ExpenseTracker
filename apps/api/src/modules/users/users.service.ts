import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as argon2 from 'argon2';
import { Model, Types } from 'mongoose';
import {
  initialsOf,
  type RegisterRequest,
  type UpdateProfileRequest,
  type UserDto,
} from '@expensetracker/shared';
import { ProblemException } from '../../common/problem.js';
import { User, UserDocument } from './user.schema.js';

export function toUserDto(user: UserDocument): UserDto {
  return {
    id: user.id as string,
    name: user.name,
    email: user.email,
    initials: initialsOf(user.name),
    monthlyIncomeHuf: user.monthlyIncomeHuf ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export const hashPassword = (password: string) =>
  argon2.hash(password, { type: argon2.argon2id });

/** AD-1: a users gyűjteményt kizárólag ez a service írja. */
@Injectable()
export class UsersService {
  /** Feljebb lévő modulok (pl. households) itt iratkoznak fel a névváltozásra, fordított függőség nélkül. */
  private readonly renameListeners: ((userId: string, name: string) => Promise<void>)[] = [];

  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  onRename(listener: (userId: string, name: string) => Promise<void>): void {
    this.renameListeners.push(listener);
  }

  async findById(id: string): Promise<UserDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.users.findById(id).exec();
  }

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.users.findOne({ email: email.trim().toLowerCase() }).exec();
  }

  async getById(id: string): Promise<UserDocument> {
    const user = await this.findById(id);
    if (!user) throw new ProblemException(HttpStatus.NOT_FOUND, 'A felhasználó nem található');
    return user;
  }

  async create(input: RegisterRequest): Promise<UserDocument> {
    await this.assertEmailFree(input.email);
    return this.users.create({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
    });
  }

  async updateProfile(id: string, input: UpdateProfileRequest): Promise<UserDocument> {
    const user = await this.getById(id);
    const renamed = input.name !== undefined && input.name !== user.name;
    if (input.name !== undefined) user.name = input.name;
    if (input.monthlyIncomeHuf !== undefined) user.monthlyIncomeHuf = input.monthlyIncomeHuf;
    const saved = await user.save();
    if (renamed) for (const listener of this.renameListeners) await listener(id, saved.name);
    return saved;
  }

  /** Minden munkamenetet megszüntet: refresh tokenek törlése, access tokenek érvénytelenítése. */
  revokeSessions(user: UserDocument): void {
    user.refreshTokens = [];
    user.tokenVersion += 1;
  }

  private async assertEmailFree(email: string): Promise<void> {
    if (await this.users.exists({ email: email.trim().toLowerCase() })) {
      throw new ProblemException(HttpStatus.CONFLICT, 'Ez az e-mail cím már foglalt', {
        errors: [{ path: 'email', message: 'Ez az e-mail cím már foglalt.' }],
      });
    }
  }
}
