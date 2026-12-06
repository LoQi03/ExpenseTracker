import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  monthRange,
  type PersonalTransactionDto,
  type PersonalTransactionRequest,
} from '@expensetracker/shared';
import { ProblemException } from '../../common/problem.js';
import { PersonalTransaction, PersonalTransactionDocument } from './personal-transaction.schema.js';

type ValidTransaction = Required<PersonalTransactionRequest>;

export function toPersonalTransactionDto(t: PersonalTransactionDocument): PersonalTransactionDto {
  return {
    id: t.id as string,
    type: t.type,
    date: t.date,
    title: t.title,
    amountHuf: t.amountHuf,
    note: t.note,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

const notFound = () => new ProblemException(HttpStatus.NOT_FOUND, 'A tétel nem található');

/** AD-1, AD-4: a personalTransactions gyűjteményt csak ez a service írja; minden lekérdezés userId-ra szűr. */
@Injectable()
export class PersonalTransactionsService {
  constructor(@InjectModel(PersonalTransaction.name) private readonly transactions: Model<PersonalTransaction>) {}

  private monthFilter(userId: string, month: string) {
    const { from, to } = monthRange(month);
    return { userId: new Types.ObjectId(userId), deletedAt: null, date: { $gte: from, $lt: to } };
  }

  /** A hónap tételei, legújabb elöl. */
  listForMonth(userId: string, month: string): Promise<PersonalTransactionDocument[]> {
    return this.transactions.find(this.monthFilter(userId, month)).sort({ date: -1, createdAt: -1 }).exec();
  }

  /** Havi bevétel és kiadás összege (a kimutatás is ezt használja). */
  async sumForMonth(userId: string, month: string): Promise<{ incomeHuf: number; expenseHuf: number }> {
    const rows = await this.transactions
      .aggregate<{ _id: string; sum: number }>([
        { $match: this.monthFilter(userId, month) },
        { $group: { _id: '$type', sum: { $sum: '$amountHuf' } } },
      ])
      .exec();
    const sum = (type: string) => rows.find((r) => r._id === type)?.sum ?? 0;
    return { incomeHuf: sum('income'), expenseHuf: sum('expense') };
  }

  /** Más felhasználó tétele ugyanúgy 404, mint a nem létező (INV-2). */
  async getForUser(userId: string, id: string): Promise<PersonalTransactionDocument> {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const t = await this.transactions
      .findOne({ _id: id, userId: new Types.ObjectId(userId), deletedAt: null })
      .exec();
    if (!t) throw notFound();
    return t;
  }

  create(userId: string, input: ValidTransaction): Promise<PersonalTransactionDocument> {
    return this.transactions.create({ ...input, userId: new Types.ObjectId(userId) });
  }

  async update(userId: string, id: string, input: ValidTransaction): Promise<PersonalTransactionDocument> {
    const t = await this.getForUser(userId, id);
    t.set(input);
    return t.save();
  }

  async softDelete(userId: string, id: string): Promise<void> {
    const t = await this.getForUser(userId, id);
    t.deletedAt = new Date();
    await t.save();
  }
}
