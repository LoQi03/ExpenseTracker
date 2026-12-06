import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import type { ProblemDetails } from '@expensetracker/shared';

const titles: Record<number, string> = {
  400: 'Hibás kérés',
  401: 'Bejelentkezés szükséges',
  403: 'Nincs jogosultság',
  404: 'Nem található',
  409: 'Ütközés',
  410: 'Már nem érvényes',
  413: 'Túl nagy fájl',
  415: 'Nem támogatott fájltípus',
  423: 'A fiók zárolva',
  429: 'Túl sok kérés',
  500: 'Váratlan hiba',
  502: 'A külső szolgáltatás hibát adott',
  503: 'A szolgáltatás nem érhető el',
  504: 'A külső szolgáltatás nem válaszolt időben',
};

/** AD-9: minden hiba application/problem+json formában megy ki. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let problem: ProblemDetails;

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null && 'type' in body && 'title' in body) {
        problem = body as ProblemDetails;
      } else {
        const detail =
          typeof body === 'string' ? body : (body as { message?: unknown }).message;
        problem = {
          type: 'about:blank',
          title: titles[status] ?? exception.name,
          status,
          ...(typeof detail === 'string' && detail !== titles[status] ? { detail } : {}),
        };
      }
    } else if (isDuplicateKeyError(exception)) {
      problem = { type: 'about:blank', title: titles[409], status: HttpStatus.CONFLICT };
    } else {
      this.logger.error(exception);
      problem = { type: 'about:blank', title: titles[500], status: HttpStatus.INTERNAL_SERVER_ERROR };
    }

    res.status(problem.status).type('application/problem+json').json(problem);
  }
}

function isDuplicateKeyError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 11000;
}
