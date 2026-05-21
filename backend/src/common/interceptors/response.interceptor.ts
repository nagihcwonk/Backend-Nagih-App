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
      map((data) => ({
        status:   statusCode,
        message:  data?.message  ?? 'Success',
        data:     data?.data     ?? data ?? null,
        meta:     data?.meta     ?? null,
        summary:  data?.summary  ?? null, // 👈 tambah ini
      })),
    );
  }
}