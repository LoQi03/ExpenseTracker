import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  monthRange,
  type ExpenseItemDto,
  type HouseholdExpenseDto,
  type householdExpenseSchema,
  type Page,
} from '@expensetracker/shared';
import type { z } from 'zod';
import { ProblemException } from '../../common/problem.js';
import type { HouseholdDocument } from '../households/household.schema.js';
import { HouseholdsService } from '../households/households.service.js';
import { HouseholdExpense, type HouseholdExpenseDocument } from './household-expense.schema.js';

/** A validált (alapértékekkel kiegészített) kérés. */
export type HouseholdExpenseInput = z.output<typeof householdExpenseSchema>;

const notFound = () => new ProblemException(HttpStatus.NOT_FOUND, 'A kiadás nem található');

type ExpenseLike = Pick<HouseholdExpense, 'householdId' | 'date' | 'store' | 'note' | 'items' | 'totalHuf' | 'createdBy' | 'createdAt' | 'updatedAt'> & {
  _id: Types.ObjectId;
};

export function toHouseholdExpenseDto(e: ExpenseLike): HouseholdExpenseDto {
  return {
    id: e._id.toString(),
    householdId: e.householdId.toString(),
    date: e.date,
    store: e.store,
    note: e.note,
    items: e.items.map(
      (i): ExpenseItemDto => ({
        name: i.name,
        quantity: i.quantity,
        totalHuf: i.totalHuf,
        purchasedBy: i.purchasedBy.map((id) => id.toString()),
      }),
    ),
    totalHuf: e.totalHuf,
    createdBy: e.createdBy.toString(),
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

/** AD-1: a householdExpenses gyűjteményt kizárólag ez a service írja és olvassa. */
@Injectable()
export class HouseholdExpensesService {
  constructor(
    @InjectModel(HouseholdExpense.name) private readonly expenses: Model<HouseholdExpense>,
    private readonly households: HouseholdsService,
  ) {}

  /** Egy háztartás egy havi kiadásai, legújabb elöl (AD-3: mindig householdId szűrővel). */
  async list(householdId: string, month: string, page = 1, pageSize = 50): Promise<Page<HouseholdExpenseDto>> {
    const filter = this.monthFilter([householdId], month);
    const [docs, total] = await Promise.all([
      this.expenses
        .find(filter)
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean<ExpenseLike[]>()
        .exec(),
      this.expenses.countDocuments(filter).exec(),
    ]);
    return { items: docs.map(toHouseholdExpenseDto), total, page, pageSize };
  }

  /**
   * Más modulok (pl. reports, AD-8) ezen át olvasnak: a megadott háztartások összes (nem törölt)
   * kiadása a hónapban, egyszerű DTO-ként (id-k stringként). A tagság ellenőrzése a hívó dolga.
   */
  async listForMonth(householdIds: string[], month: string): Promise<HouseholdExpenseDto[]> {
    if (householdIds.length === 0) return [];
    const docs = await this.expenses
      .find(this.monthFilter(householdIds, month))
      .sort({ date: -1, createdAt: -1 })
      .lean<ExpenseLike[]>()
      .exec();
    return docs.map(toHouseholdExpenseDto);
  }

  async get(householdId: string, expenseId: string): Promise<HouseholdExpenseDto> {
    return toHouseholdExpenseDto(await this.getDoc(householdId, expenseId));
  }

  async create(h: HouseholdDocument, userId: string, input: HouseholdExpenseInput): Promise<HouseholdExpenseDto> {
    const doc = await this.expenses.create({
      householdId: h._id,
      ...this.toFields(h, input),
      createdBy: new Types.ObjectId(userId),
      deletedAt: null,
    });
    return toHouseholdExpenseDto(doc);
  }

  /** Teljes csere; a végösszeg újraszámolódik (3.4). */
  async update(h: HouseholdDocument, expenseId: string, input: HouseholdExpenseInput): Promise<HouseholdExpenseDto> {
    const doc = await this.getDoc(h.id as string, expenseId);
    doc.set(this.toFields(h, input));
    return toHouseholdExpenseDto(await doc.save());
  }

  /** Soft delete: a listából és a kimutatásból eltűnik (3.4). */
  async softDelete(householdId: string, expenseId: string): Promise<void> {
    const doc = await this.getDoc(householdId, expenseId);
    doc.deletedAt = new Date();
    await doc.save();
  }

  private monthFilter(householdIds: string[], month: string) {
    const { from, to } = monthRange(month);
    return {
      householdId: { $in: householdIds.map((id) => new Types.ObjectId(id)) },
      deletedAt: null,
      date: { $gte: from, $lt: to },
    };
  }

  private async getDoc(householdId: string, expenseId: string): Promise<HouseholdExpenseDocument> {
    if (!Types.ObjectId.isValid(expenseId)) throw notFound();
    const doc = await this.expenses
      .findOne({ _id: expenseId, householdId: new Types.ObjectId(householdId), deletedAt: null })
      .exec();
    if (!doc) throw notFound();
    return doc;
  }

  /** Ellenőrzi a „ki vette” tagokat, és a szerveren számolja a végösszeget (AD-6, INV-3). */
  private toFields(h: HouseholdDocument, input: HouseholdExpenseInput) {
    const errors: { path: string; message: string }[] = [];
    input.items.forEach((item, i) =>
      item.purchasedBy.forEach((id, j) => {
        if (!this.households.isKnownMember(h, id)) {
          errors.push({ path: `items.${i}.purchasedBy.${j}`, message: 'Nem tagja a háztartásnak.' });
        }
      }),
    );
    if (errors.length) throw new ProblemException(HttpStatus.BAD_REQUEST, 'Hibás kérés', { errors });
    const items = input.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      totalHuf: item.totalHuf,
      // Egy tag egyszer szerepeljen, a sorrend marad (splitEvenly a sorrendre épít).
      purchasedBy: [...new Set(item.purchasedBy.map((id) => id.toLowerCase()))].map((id) => new Types.ObjectId(id)),
    }));
    return {
      date: input.date,
      store: input.store,
      note: input.note,
      items,
      totalHuf: items.reduce((sum, item) => sum + item.totalHuf, 0),
    };
  }
}
