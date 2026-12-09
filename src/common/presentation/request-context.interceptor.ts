import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { RequestContext } from '../infrastructure/request-context.js';
import type { CorrelatedRequest } from './correlation-id.js';

/**
 * Opens the `RequestContext` of each request around its handler, with the id `correlationIdMiddleware` gave it
 * (D-248). It is an interceptor, not part of the middleware, because the body parser runs between the two and
 * would lose the context: an interceptor runs right before the controller, after the body is read.
 */
@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const correlationId = context.switchToHttp().getRequest<CorrelatedRequest>().correlationId;
    if (correlationId === undefined) return next.handle();
    // `handle()` is called inside `run`: Nest binds the handler to the async context it is called in.
    return new Observable((subscriber) =>
      RequestContext.run(correlationId, () => next.handle().subscribe(subscriber)),
    );
  }
}
