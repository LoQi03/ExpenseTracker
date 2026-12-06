import { HttpException, HttpStatus } from '@nestjs/common';
import type { ProblemDetails } from '@expensetracker/shared';

/** Domain hiba, amelyet a globális filter problem+json válasszá alakít (AD-9). */
export class ProblemException extends HttpException {
  constructor(status: HttpStatus, title: string, extra: Partial<ProblemDetails> = {}) {
    super({ type: 'about:blank', title, status, ...extra } satisfies ProblemDetails, status);
  }
}
