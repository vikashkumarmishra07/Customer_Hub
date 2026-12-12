import { Request, Response, NextFunction } from 'express';
import { ZodTypeAny, ZodError } from 'zod';
import { AppError } from '../utils/errors';

function formatZodMessage(err: ZodError, fallback: string): string {
  const messages = err.issues.map((issue) => {
    const field = issue.path.length > 0 ? `${String(issue.path[0])}: ` : '';
    return `${field}${issue.message}`;
  });
  return messages.length > 0 ? messages.join('. ') : fallback;
}

export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(
          new AppError(
            formatZodMessage(err, 'Validation failed'),
            400,
            'VALIDATION_ERROR',
            err.flatten().fieldErrors
          )
        );
      }
      next(err);
    }
  };
}

export function validateQuery(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse(req.query);
      req.query = parsed as unknown as Request['query'];
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(
          new AppError(
            formatZodMessage(err, 'Invalid query parameters'),
            400,
            'VALIDATION_ERROR',
            err.flatten().fieldErrors
          )
        );
      }
      next(err);
    }
  };
}
