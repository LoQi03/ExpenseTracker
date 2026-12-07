import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ReceiptScanJobDto, ReceiptScanResult } from '@expensetracker/shared';
import type { Model } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { ProblemException } from '../../common/problem.js';
import { ENV, type Env } from '../../config/env.js';
import { DeepSeekClient, DeepSeekError } from './deepseek.client.js';
import { ReceiptScanUsage } from './receipt-scan-usage.schema.js';
import { parseReceiptScan } from './receipt-scan.parser.js';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface ReceiptScanOptions {
  timeoutMs: number;
  dailyPerUser: number;
  monthlyLimit: number;
}
/** A korlátok providerként, hogy a tesztek felülírhassák. */
export const RECEIPT_SCAN_OPTIONS = Symbol('RECEIPT_SCAN_OPTIONS');

/** A kép típusa a bájtok alapján (nem a kliens által küldött mimetype szerint). */
export function detectImageType(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

const budapestDay = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Budapest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);

class TimeoutError extends Error {}

/** Egy beolvasás meddig kérdezhető le (a leghosszabb DeepSeek várakozásnál bőven több). */
const JOB_TTL_MS = 30 * 60 * 1000;

interface Job {
  id: string;
  userId: string;
  status: ReceiptScanJobDto['status'];
  createdAt: number;
  result?: ReceiptScanResult;
  error?: { title: string; status: number; detail?: string };
}

const toJobDto = (job: Job): ReceiptScanJobDto => ({
  id: job.id,
  status: job.status,
  ...(job.result ? { result: job.result } : {}),
  ...(job.error ? { error: { title: job.error.title, status: job.error.status, ...(job.error.detail ? { detail: job.error.detail } : {}) } } : {}),
});

@Injectable()
export class ReceiptScanService {
  private readonly logger = new Logger(ReceiptScanService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(RECEIPT_SCAN_OPTIONS) private readonly options: ReceiptScanOptions,
    @Inject(DeepSeekClient) private readonly client: DeepSeekClient,
    @InjectModel(ReceiptScanUsage.name) private readonly usage: Model<ReceiptScanUsage>,
  ) {}

  /** Háttérben futó beolvasások (memóriában; egy api példány fut). */
  private readonly jobs = new Map<string, Job>();

  /** AD-7: a kép csak a memóriában él, nem tárolódik; a válasz csak javaslat (INV-5). */
  async scan(userId: string, image: Buffer | undefined): Promise<ReceiptScanResult> {
    const mimeType = await this.prepare(userId, image);
    return this.read(image!, mimeType);
  }

  /**
   * Ugyanaz, mint a scan, de azonnal visszatér egy azonosítóval, és a DeepSeek hívás a háttérben fut.
   * Így a telefon / proxy tétlenségi időkorlátja (pl. iOS ~60 s) nem szakítja meg a hosszú beolvasást.
   */
  async start(userId: string, image: Buffer | undefined): Promise<ReceiptScanJobDto> {
    const mimeType = await this.prepare(userId, image);
    this.sweep();
    const job: Job = { id: randomUUID(), userId, status: 'pending', createdAt: Date.now() };
    this.jobs.set(job.id, job);
    this.read(image!, mimeType).then(
      (result) => {
        job.status = 'done';
        job.result = result;
      },
      (e: unknown) => {
        job.status = 'error';
        job.error =
          e instanceof ProblemException
            ? (e.getResponse() as Job['error'])
            : { title: 'Váratlan hiba', status: HttpStatus.INTERNAL_SERVER_ERROR };
      },
    );
    return toJobDto(job);
  }

  /** Csak a saját beolvasás kérdezhető le; idegen vagy lejárt azonosító: 404. */
  getJob(userId: string, id: string): ReceiptScanJobDto {
    this.sweep();
    const job = this.jobs.get(id);
    if (!job || job.userId !== userId) {
      throw new ProblemException(HttpStatus.NOT_FOUND, 'A beolvasás nem található');
    }
    return toJobDto(job);
  }

  /** A kész vagy elakadt feladatok JOB_TTL_MS után törlődnek. */
  private sweep(): void {
    const limit = Date.now() - JOB_TTL_MS;
    for (const [id, job] of this.jobs) if (job.createdAt < limit) this.jobs.delete(id);
  }

  /** Ellenőrzés és keret-foglalás; a kép típusát adja vissza. */
  private async prepare(userId: string, image: Buffer | undefined): Promise<string> {
    if (!this.env.DEEPSEEK_API_KEY) {
      throw new ProblemException(HttpStatus.SERVICE_UNAVAILABLE, 'A blokk beolvasás nincs beállítva');
    }
    if (!image || image.length === 0) {
      throw new ProblemException(HttpStatus.BAD_REQUEST, 'Hiányzik a kép');
    }
    if (image.length > MAX_IMAGE_BYTES) {
      throw new ProblemException(HttpStatus.PAYLOAD_TOO_LARGE, 'A kép legfeljebb 10 MB lehet');
    }
    const mimeType = detectImageType(image);
    if (!mimeType) {
      throw new ProblemException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'Csak JPEG, PNG vagy WebP kép tölthető fel');
    }

    await this.reserve(userId);
    return mimeType;
  }

  /** A DeepSeek hívás időkorláttal, és a válasz értelmezése. */
  private async read(image: Buffer, mimeType: string): Promise<ReceiptScanResult> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new TimeoutError());
      }, this.options.timeoutMs);
    });

    let text: string;
    try {
      text = await Promise.race([this.client.readReceipt({ buffer: image, mimeType }, controller.signal), timeout]);
    } catch (e) {
      if (e instanceof TimeoutError || controller.signal.aborted) {
        this.logger.warn('DeepSeek időtúllépés');
        throw new ProblemException(HttpStatus.GATEWAY_TIMEOUT, 'A blokk beolvasása túl sokáig tartott');
      }
      // Csak a hiba típusa / státusza kerül a naplóba, kép és kulcs soha (INV-6).
      this.logger.warn(e instanceof DeepSeekError ? e.message : 'DeepSeek: ismeretlen hiba');
      throw new ProblemException(HttpStatus.BAD_GATEWAY, 'A blokk beolvasó szolgáltatás nem érhető el');
    } finally {
      clearTimeout(timer);
    }

    const result = parseReceiptScan(text);
    if (!result) {
      this.logger.warn('DeepSeek: értelmezhetetlen válasz');
      throw new ProblemException(HttpStatus.BAD_GATEWAY, 'Nem sikerült kiolvasni a blokkot');
    }
    return result;
  }

  /** Atomikus foglalás: előbb a havi globális, aztán a napi felhasználói keret. */
  private async reserve(userId: string): Promise<void> {
    const now = new Date();
    const day = budapestDay(now);
    const month = day.slice(0, 7);
    const days = (n: number) => new Date(now.getTime() + n * 24 * 60 * 60 * 1000);

    if (!(await this.increment(`month:${month}`, this.options.monthlyLimit, days(400)))) {
      throw new ProblemException(HttpStatus.TOO_MANY_REQUESTS, 'A havi blokk beolvasási keret elfogyott', {
        detail: 'Ebben a hónapban már nem lehet több blokkot beolvasni.',
      });
    }
    if (!(await this.increment(`day:${userId}:${day}`, this.options.dailyPerUser, days(3)))) {
      await this.usage.updateOne({ _id: `month:${month}` }, { $inc: { count: -1 } });
      throw new ProblemException(HttpStatus.TOO_MANY_REQUESTS, 'Elérted a napi blokk beolvasási keretet', {
        detail: `Naponta legfeljebb ${this.options.dailyPerUser} blokkot olvashatsz be. Holnap újra próbálhatod.`,
      });
    }
  }

  /** Növeli a számlálót, ha még a korlát alatt van; ha nem, a duplikált kulcs jelzi a betelt keretet. */
  private async increment(id: string, limit: number, expiresAt: Date): Promise<boolean> {
    try {
      await this.usage.updateOne(
        { _id: id, count: { $lt: limit } },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true },
      );
      return true;
    } catch (e) {
      if (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 11000) return false;
      throw e;
    }
  }
}
