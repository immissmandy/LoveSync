import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function parseOrThrow<T>(schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: ZodError } }, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    const detail = first ? `${first.path.join('.') || 'field'}: ${first.message}` : 'Invalid input';
    throw new AppError(400, 'VALIDATION_ERROR', detail);
  }
  return result.data;
}

export function handleError(err: FastifyError | Error, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof AppError) {
    return reply.status(err.statusCode).send({
      error: { code: err.code, message: err.message },
    });
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: first ? `${first.path.join('.') || 'field'}: ${first.message}` : 'Invalid input',
      },
    });
  }

  const fastifyErr = err as FastifyError;
  if (fastifyErr.statusCode === 429) {
    return reply.status(429).send({
      error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment.' },
    });
  }
  if (fastifyErr.statusCode && fastifyErr.statusCode >= 400 && fastifyErr.statusCode < 500) {
    return reply.status(fastifyErr.statusCode).send({
      error: { code: 'BAD_REQUEST', message: 'Request could not be processed.' },
    });
  }

  req.log.error({ err: { name: err.name, message: err.message } }, 'Unhandled request error');
  return reply.status(500).send({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' },
  });
}
