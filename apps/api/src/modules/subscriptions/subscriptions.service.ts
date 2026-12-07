import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  nextSubscriptionOccurrence,
  subscriptionOccurrences,
  todayInBudapest,
  type SubscriptionDto,
  type subscriptionSchema,
} from '@expensetracker/shared';
import type { z } from 'zod';
import { ProblemException } from '../../common/problem.js';
import { HouseholdExpensesService } from '../household-expenses/household-expenses.service.js';
import type { HouseholdDocument } from '../households/household.schema.js';
import { HouseholdsService } from '../households/households.service.js';
import { Subscription, type SubscriptionDocument } from './subscription.schema.js';

export type SubscriptionInput = z.output<typeof subscriptionSchema>;

const notFound = () => new ProblemException(HttpStatus.NOT_FOUND, 'Az előfizetés nem található');

export function toSubscriptionDto(s: SubscriptionDocument, today = todayInBudapest()): SubscriptionDto {
  return {
    id: s.id as string,
    householdId: s.householdId.toString(),
    name: s.name,
    amountHuf: s.amountHuf,
    intervalMonths: s.intervalMonths,
    startDate: s.startDate,
    endDate: s.endDate,
    sharedBy: s.sharedBy.map((id) => id.toString()),
    note: s.note,
    // A ma esedékes alkalom ilyenkor már rögzítve van, így a „következő” a ma utáni.
    nextDueDate: nextSubscriptionOccurrence(s, s.generatedThrough && s.generatedThrough > today ? s.generatedThrough : today),
    monthlyCostHuf: Math.round(s.amountHuf / s.intervalMonths),
    createdBy: s.createdBy.toString(),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

/**
 * Előfizetések: ismétlődő háztartási kiadások. AD-1: a subscriptions gyűjteményt csak ez a service
 * írja; a kiadásokat a HouseholdExpensesService-en át rögzíti.
 *
 * Rögzítés: nincs ütemező. Minden kiadás-olvasás (lista, kimutatás) előtt, illetve mentéskor a
 * service rögzíti a mai napig (Europe/Budapest) esedékes, még nem rögzített alkalmakat.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectModel(Subscription.name) private readonly subscriptions: Model<Subscription>,
    private readonly households: HouseholdsService,
    private readonly expenses: HouseholdExpensesService,
  ) {
    expenses.onBeforeRead((ids) => this.generateDue(ids));
  }

  async list(householdId: string): Promise<SubscriptionDto[]> {
    await this.generateDue([householdId]);
    const docs = await this.subscriptions
      .find({ householdId: new Types.ObjectId(householdId), deletedAt: null })
      .collation({ locale: 'hu' })
      .sort({ name: 1 })
      .exec();
    const today = todayInBudapest();
    return docs.map((d) => toSubscriptionDto(d, today));
  }

  async get(householdId: string, id: string): Promise<SubscriptionDto> {
    await this.generateDue([householdId]);
    return toSubscriptionDto(await this.getDoc(householdId, id));
  }

  async create(h: HouseholdDocument, userId: string, input: SubscriptionInput): Promise<SubscriptionDto> {
    const doc = await this.subscriptions.create({
      householdId: h._id,
      ...this.toFields(h, input),
      generatedThrough: null,
      nextDueDate: input.startDate,
      createdBy: new Types.ObjectId(userId),
      deletedAt: null,
    });
    await this.generateFor(doc);
    return toSubscriptionDto(doc);
  }

  /**
   * Teljes csere. A már rögzített kiadások maradnak (azokat a kiadásoknál lehet javítani);
   * a változás a következő, még nem rögzített alkalmaktól érvényes.
   */
  async update(h: HouseholdDocument, id: string, input: SubscriptionInput): Promise<SubscriptionDto> {
    const doc = await this.getDoc(h.id as string, id);
    doc.set(this.toFields(h, input));
    doc.nextDueDate = nextSubscriptionOccurrence(doc, doc.generatedThrough);
    await doc.save();
    await this.generateFor(doc);
    return toSubscriptionDto(doc);
  }

  /** Soft delete: több kiadást nem rögzít; a már rögzítettek megmaradnak. */
  async softDelete(householdId: string, id: string): Promise<void> {
    const doc = await this.getDoc(householdId, id);
    doc.deletedAt = new Date();
    await doc.save();
  }

  /** A háztartások mai napig esedékes, még nem rögzített alkalmainak rögzítése. */
  async generateDue(householdIds: string[], today = todayInBudapest()): Promise<void> {
    if (householdIds.length === 0) return;
    const due = await this.subscriptions
      .find({
        householdId: { $in: householdIds.map((id) => new Types.ObjectId(id)) },
        deletedAt: null,
        nextDueDate: { $ne: null, $lte: today },
      })
      .exec();
    for (const doc of due) await this.generateFor(doc, today);
  }

  private async generateFor(doc: SubscriptionDocument, today = todayInBudapest()): Promise<void> {
    const dates = subscriptionOccurrences(doc, today, doc.generatedThrough);
    if (dates.length === 0) return;
    const h = await this.households.findById(doc.householdId.toString());
    if (!h) return;
    const note = doc.note ? `Előfizetés · ${doc.note}` : 'Előfizetés';
    for (const date of dates) {
      await this.expenses.createFromSubscription({
        householdId: doc.householdId,
        subscriptionId: doc._id,
        date,
        name: doc.name,
        note,
        amountHuf: doc.amountHuf,
        sharedBy: doc.sharedBy,
        createdBy: doc.createdBy,
      });
    }
    const last = dates[dates.length - 1]!;
    // Feltételes frissítés: párhuzamos rögzítésnél sem lép vissza a generatedThrough.
    const nextDueDate = nextSubscriptionOccurrence(doc, last);
    await this.subscriptions.updateOne(
      { _id: doc._id, $or: [{ generatedThrough: null }, { generatedThrough: { $lt: last } }] },
      { $set: { generatedThrough: last, nextDueDate } },
    );
    doc.generatedThrough = last;
    doc.nextDueDate = nextDueDate;
  }

  private async getDoc(householdId: string, id: string): Promise<SubscriptionDocument> {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const doc = await this.subscriptions
      .findOne({ _id: id, householdId: new Types.ObjectId(householdId), deletedAt: null })
      .exec();
    if (!doc) throw notFound();
    return doc;
  }

  /** A tagok ellenőrzése, mint a kiadásoknál (AD-6). */
  private toFields(h: HouseholdDocument, input: SubscriptionInput) {
    const errors = input.sharedBy
      .map((id, j) => (this.households.isKnownMember(h, id) ? null : { path: `sharedBy.${j}`, message: 'Nem tagja a háztartásnak.' }))
      .filter((e) => e !== null);
    if (errors.length) throw new ProblemException(HttpStatus.BAD_REQUEST, 'Hibás kérés', { errors });
    return {
      name: input.name,
      amountHuf: input.amountHuf,
      intervalMonths: input.intervalMonths,
      startDate: input.startDate,
      endDate: input.endDate,
      sharedBy: [...new Set(input.sharedBy.map((id) => id.toLowerCase()))].map((id) => new Types.ObjectId(id)),
      note: input.note,
    };
  }
}
