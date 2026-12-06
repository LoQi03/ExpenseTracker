import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  initialsOf,
  type HouseholdDto,
  type HouseholdRole,
} from '@expensetracker/shared';
import { ProblemException } from '../../common/problem.js';
import { UsersService } from '../users/users.service.js';
import { Household, HouseholdDocument, HouseholdMember } from './household.schema.js';

const notFound = () => new ProblemException(HttpStatus.NOT_FOUND, 'A háztartás nem található');

export function activeMembers(h: HouseholdDocument): HouseholdMember[] {
  return h.members.filter((m) => m.leftAt === null);
}

export function memberOf(h: HouseholdDocument, userId: string): HouseholdMember | undefined {
  return h.members.find((m) => m.userId.toString() === userId && m.leftAt === null);
}

export function toHouseholdDto(h: HouseholdDocument, userId: string): HouseholdDto {
  return {
    id: h.id as string,
    name: h.name,
    myRole: memberOf(h, userId)?.role ?? 'member',
    // Aktív tagok elöl, csatlakozás sorrendjében; utánuk a korábbi tagok.
    members: [...h.members]
      .sort((a, b) => Number(a.leftAt !== null) - Number(b.leftAt !== null))
      .map((m) => ({
        userId: m.userId.toString(),
        name: m.name,
        initials: initialsOf(m.name),
        role: m.role,
        active: m.leftAt === null,
      })),
    createdAt: h.createdAt.toISOString(),
  };
}

/** AD-1: a households gyűjteményt kizárólag ez a service írja. */
@Injectable()
export class HouseholdsService {
  constructor(
    @InjectModel(Household.name) private readonly households: Model<Household>,
    users: UsersService,
  ) {
    users.onRename((userId, name) => this.renameMember(userId, name));
  }

  /** A felhasználó aktív háztartásai (Háztartásaim). */
  listForUser(userId: string): Promise<HouseholdDocument[]> {
    return this.households
      .find({ deletedAt: null, members: { $elemMatch: { userId: new Types.ObjectId(userId), leftAt: null } } })
      .collation({ locale: 'hu' })
      .sort({ name: 1 })
      .exec();
  }

  async findById(id: string): Promise<HouseholdDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.households.findOne({ _id: id, deletedAt: null }).exec();
  }

  async getById(id: string): Promise<HouseholdDocument> {
    const h = await this.findById(id);
    if (!h) throw notFound();
    return h;
  }

  create(name: string, user: { id: string; name: string }): Promise<HouseholdDocument> {
    return this.households.create({
      name,
      members: [{ userId: new Types.ObjectId(user.id), name: user.name, role: 'owner', joinedAt: new Date(), leftAt: null }],
    });
  }

  async rename(h: HouseholdDocument, name: string): Promise<HouseholdDocument> {
    h.name = name;
    return h.save();
  }

  async softDelete(h: HouseholdDocument): Promise<void> {
    h.deletedAt = new Date();
    await h.save();
  }

  /** Meghívó elfogadásakor (invites modul hívja). Korábbi tag visszatérhet. */
  async addMember(h: HouseholdDocument, user: { id: string; name: string }): Promise<HouseholdDocument> {
    if (memberOf(h, user.id)) return h;
    const former = h.members.find((m) => m.userId.toString() === user.id);
    if (former) {
      former.leftAt = null;
      former.role = 'member';
      former.name = user.name;
      former.joinedAt = new Date();
    } else {
      h.members.push({ userId: new Types.ObjectId(user.id), name: user.name, role: 'member', joinedAt: new Date(), leftAt: null });
    }
    return h.save();
  }

  /** Kilépés (saját maga) vagy eltávolítás (tulajdonos). A tétel-hivatkozások miatt a tag bejegyzése megmarad. */
  async removeMember(h: HouseholdDocument, userId: string): Promise<HouseholdDocument> {
    const member = memberOf(h, userId);
    if (!member) throw new ProblemException(HttpStatus.NOT_FOUND, 'A tag nem található');
    if (member.role === 'owner' && activeMembers(h).filter((m) => m.role === 'owner').length === 1) {
      throw new ProblemException(HttpStatus.CONFLICT, 'Az utolsó tulajdonos nem léphet ki', {
        detail: 'Előbb adj tulajdonosi jogot egy másik tagnak, vagy töröld a háztartást.',
      });
    }
    member.leftAt = new Date();
    return h.save();
  }

  async setRole(h: HouseholdDocument, userId: string, role: HouseholdRole): Promise<HouseholdDocument> {
    const member = memberOf(h, userId);
    if (!member) throw new ProblemException(HttpStatus.NOT_FOUND, 'A tag nem található');
    if (member.role === 'owner' && role !== 'owner' && activeMembers(h).filter((m) => m.role === 'owner').length === 1) {
      throw new ProblemException(HttpStatus.CONFLICT, 'Legalább egy tulajdonos kell');
    }
    member.role = role;
    return h.save();
  }

  /** Profil névváltozásakor a tag-pillanatképek frissítése. */
  async renameMember(userId: string, name: string): Promise<void> {
    await this.households.updateMany(
      { 'members.userId': new Types.ObjectId(userId) },
      { $set: { 'members.$[m].name': name } },
      { arrayFilters: [{ 'm.userId': new Types.ObjectId(userId) }] },
    );
  }

  /** Aktuális vagy korábbi tag-e (AD-6: `purchasedBy` csak ilyen lehet). */
  isKnownMember(h: HouseholdDocument, userId: string): boolean {
    return h.members.some((m) => m.userId.toString() === userId);
  }
}
