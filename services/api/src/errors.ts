import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { logEvent } from './observability/logger';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const badRequest = (code: string, message: string, details?: unknown) =>
  new ApiError(400, code, message, details);

export const unauthorized = (code = 'unauthorized', message = 'Authentication required.') =>
  new ApiError(401, code, message);

export const quotaExceeded = () =>
  new ApiError(402, 'quota_exceeded', 'Monthly fair-use limit reached. Upgrade to continue.');

function requestIdOf(req: any): string | undefined {
  return typeof req?.requestId === 'string' ? req.requestId : undefined;
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err, req, reply) => {
    const requestId = requestIdOf(req);

    if (err instanceof ApiError) {
      return reply.status(err.status).send({
        error: { code: err.code, message: err.message, details: err.details, requestId },
      });
    }
    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'validation_error',
          message: 'Invalid request.',
          details: err.issues,
          requestId,
        },
      });
    }
    const status = (err as any).statusCode;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return reply.status(status).send({
        error: { code: (err as any).code || 'request_error', message: err.message, requestId },
      });
    }
    req.log?.error?.(err);
    logEvent('error', { requestId, message: (err as Error)?.message });
    return reply.status(500).send({
      error: { code: 'internal', message: 'Something went wrong.', requestId },
    });
  });

  app.setNotFoundHandler((req, reply) => {
    reply.status(404).send({
      error: { code: 'not_found', message: 'Route not found.', requestId: requestIdOf(req) },
    });
  });
}
