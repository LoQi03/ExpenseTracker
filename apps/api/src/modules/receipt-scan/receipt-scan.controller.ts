import {
  BadRequestException,
  CallHandler,
  Controller,
  ExecutionContext,
  HttpCode,
  HttpStatus,
  Injectable,
  PayloadTooLargeException,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { ReceiptScanResult } from '@expensetracker/shared';
import { CurrentUser, type AuthUser } from '../../common/decorators.js';
import { ProblemException } from '../../common/problem.js';
import { MAX_IMAGE_BYTES, ReceiptScanService } from './receipt-scan.service.js';

/** A multer által memóriában tartott fájl (csak a használt mezők). */
interface UploadedImage {
  buffer: Buffer;
  size: number;
}

/** Multer memória tároló, egy `image` fájl, max 10 MB; a hibák magyar problem+json-ként mennek ki. */
@Injectable()
class ReceiptImageInterceptor extends FileInterceptor('image', {
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 5, parts: 6 },
}) {
  override async intercept(context: ExecutionContext, next: CallHandler) {
    try {
      return await super.intercept(context, next);
    } catch (e) {
      if (e instanceof PayloadTooLargeException) {
        throw new ProblemException(HttpStatus.PAYLOAD_TOO_LARGE, 'A kép legfeljebb 10 MB lehet');
      }
      if (e instanceof BadRequestException) {
        throw new ProblemException(HttpStatus.BAD_REQUEST, 'Hibás feltöltés: egyetlen képet küldj');
      }
      throw e;
    }
  }
}

/** E05, AD-7: blokk kép → tétel-javaslat. Semmit nem ment (INV-5). */
@Controller('receipt-scans')
export class ReceiptScanController {
  constructor(private readonly scans: ReceiptScanService) {}

  @Post()
  @HttpCode(200)
  @UseInterceptors(ReceiptImageInterceptor)
  scan(@CurrentUser() user: AuthUser, @UploadedFile() file: UploadedImage | undefined): Promise<ReceiptScanResult> {
    return this.scans.scan(user.id, file?.buffer);
  }
}
