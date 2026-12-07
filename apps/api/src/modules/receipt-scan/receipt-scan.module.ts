import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ENV, type Env } from '../../config/env.js';
import { DeepSeekClient } from './deepseek.client.js';
import { ReceiptScanUsage, ReceiptScanUsageSchema } from './receipt-scan-usage.schema.js';
import { ReceiptScanController } from './receipt-scan.controller.js';
import { RECEIPT_SCAN_OPTIONS, ReceiptScanService, type ReceiptScanOptions } from './receipt-scan.service.js';

/** E05, AD-7: blokk beolvasás a DeepSeekkel; a `receiptScanUsage` gyűjtemény ezé a modulé. */
@Module({
  imports: [MongooseModule.forFeature([{ name: ReceiptScanUsage.name, schema: ReceiptScanUsageSchema }])],
  controllers: [ReceiptScanController],
  providers: [
    DeepSeekClient,
    ReceiptScanService,
    {
      provide: RECEIPT_SCAN_OPTIONS,
      inject: [ENV],
      useFactory: (env: Env): ReceiptScanOptions => ({
        // Egy hosszú blokk kiolvasása a DeepSeeknek 20 s-nál tovább is tarthat (Máté, 2026-12-07).
        timeoutMs: env.DEEPSEEK_TIMEOUT_SECONDS * 1000,
        dailyPerUser: 30,
        monthlyLimit: env.DEEPSEEK_MONTHLY_SCAN_LIMIT,
      }),
    },
  ],
})
export class ReceiptScanModule {}
