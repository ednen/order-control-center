import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { throwError, timer } from 'rxjs';
import { retry } from 'rxjs/operators';

const MAX_ATTEMPTS = 3;

/**
 * Retries only what is safe to retry. A failed POST may have been applied
 * server-side, so replaying it could double-charge a customer; only idempotent
 * verbs and genuinely transient statuses are retried.
 */
export const retryInterceptor: HttpInterceptorFn = (request, next) => {
  const idempotent = request.method === 'GET' || request.method === 'HEAD';
  if (!idempotent) return next(request);

  return next(request).pipe(
    retry({
      count: MAX_ATTEMPTS,
      delay: (error, attempt) => {
        if (!(error instanceof HttpErrorResponse) || !isTransient(error.status)) {
          return throwError(() => error);
        }
        return timer(300 * 2 ** (attempt - 1));
      },
    }),
  );
};

const isTransient = (status: number): boolean =>
  status === 0 || status === 408 || status === 429 || status >= 500;
