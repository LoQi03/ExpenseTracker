import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { HouseholdDto, InviteDto, InvitePreviewDto } from '@expensetracker/shared';
import { ProblemException } from '../../common/problem.js';
import { ENV, type Env } from '../../config/env.js';
import type { HouseholdDocument } from '../households/household.schema.js';
import { activeMembers, HouseholdsService, memberOf, toHouseholdDto } from '../households/households.service.js';
import { UsersService } from '../users/users.service.js';
import { Invite, InviteDocument } from './invite.schema.js';

/** AD-5: alapból 7 napig érvényes. */
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function toInviteDto(invite: InviteDocument, url?: string): InviteDto {
  return {
    id: invite.id as string,
    ...(url ? { url } : {}),
    expiresAt: invite.expiresAt.toISOString(),
    createdAt: invite.createdAt.toISOString(),
  };
}

type InviteState =
  | { ok: true; invite: InviteDocument; household: HouseholdDocument }
  | { ok: false; status: HttpStatus; title: string; household?: HouseholdDocument };

/** AD-1: az invites gyűjteményt kizárólag ez a service írja. */
@Injectable()
export class InvitesService {
  constructor(
    @InjectModel(Invite.name) private readonly invites: Model<Invite>,
    private readonly households: HouseholdsService,
    private readonly users: UsersService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Új link; a tokent csak most adjuk vissza, utána nem visszafejthető. */
  async create(h: HouseholdDocument, userId: string, from: { origin?: string; host?: string } = {}): Promise<InviteDto> {
    const token = randomBytes(32).toString('base64url');
    const invite = await this.invites.create({
      householdId: h._id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      createdBy: new Types.ObjectId(userId),
    });
    // A böngésző saját címe nyer: így a link akkor is jó, ha a PUBLIC_APP_URL elavult (pl. localhost).
    const base = (from.origin || this.env.PUBLIC_APP_URL || from.host || '').replace(/\/+$/, '');
    return toInviteDto(invite, `${base}/meghivo/${token}`);
  }

  async listActive(h: HouseholdDocument): Promise<InviteDto[]> {
    const items = await this.invites
      .find({ householdId: h._id, revokedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .exec();
    return items.map((i) => toInviteDto(i));
  }

  async revoke(h: HouseholdDocument, inviteId: string): Promise<void> {
    const invite = Types.ObjectId.isValid(inviteId)
      ? await this.invites.findOne({ _id: inviteId, householdId: h._id }).exec()
      : null;
    if (!invite) throw new ProblemException(HttpStatus.NOT_FOUND, 'A meghívó nem található');
    if (invite.revokedAt) return;
    invite.revokedAt = new Date();
    await invite.save();
  }

  async preview(token: string): Promise<InvitePreviewDto> {
    const state = await this.resolve(token);
    if (!state.ok && !state.household) throw new ProblemException(state.status, state.title);
    const h = state.ok ? state.household : state.household!;
    return {
      householdName: h.name,
      memberCount: activeMembers(h).length,
      valid: state.ok,
      ...(state.ok ? {} : { reason: state.title }),
    };
  }

  /** Csatlakozás; aki már tag, annál nem hiba (pl. dupla koppintás). */
  async accept(token: string, userId: string): Promise<HouseholdDto> {
    const state = await this.resolve(token);
    if (!state.ok) throw new ProblemException(state.status, state.title);
    if (memberOf(state.household, userId)) return toHouseholdDto(state.household, userId);
    const user = await this.users.getById(userId);
    const saved = await this.households.addMember(state.household, { id: userId, name: user.name });
    await this.invites.updateOne({ _id: state.invite._id }, { $inc: { uses: 1 } });
    return toHouseholdDto(saved, userId);
  }

  /** INV-4: lejárt vagy visszavont link 410, ismeretlen (vagy törölt háztartás) 404. */
  private async resolve(token: string): Promise<InviteState> {
    const unknown = { ok: false as const, status: HttpStatus.NOT_FOUND, title: 'A meghívó nem létezik' };
    if (!token || token.length > 100) return unknown;
    const invite = await this.invites.findOne({ tokenHash: hashToken(token) }).exec();
    if (!invite) return unknown;
    const household = await this.households.findById(invite.householdId.toString());
    if (!household) return { ...unknown, title: 'A háztartás már nem létezik' };
    if (invite.revokedAt) return { ok: false, status: HttpStatus.GONE, title: 'A meghívót visszavonták', household };
    if (invite.expiresAt.getTime() <= Date.now()) {
      return { ok: false, status: HttpStatus.GONE, title: 'A meghívó lejárt', household };
    }
    return { ok: true, invite, household };
  }
}
