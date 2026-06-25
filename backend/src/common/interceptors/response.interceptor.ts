import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const response = ctx.getResponse();
    const statusCode = response.statusCode;

    return next.handle().pipe(
      map((data) => {
        const payload: Record<string, any> = {
          status:   statusCode,
          message:  data?.message  ?? 'Success',
          data:     data?.data     ?? data ?? null,
          meta:     data?.meta     ?? null,
          summary:  data?.summary  ?? null,
        }

        if (data?.session_id !== undefined) {
          payload.session_id = data.session_id
        }

        if (data?.is_new_session !== undefined) {
          payload.is_new_session = data.is_new_session
        }

        if (data?.thread_mode !== undefined) {
          payload.thread_mode = data.thread_mode
        }

        return payload
      }),
    );
  }
}
