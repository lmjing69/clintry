import type { z } from 'zod';
import { ValidationError } from '../core/errors.js';

/**
 * Validate data against a Zod schema and throw ValidationError on failure.
 * Used by API routers to standardize request body / query validation.
 */
export function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i: z.ZodIssue) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    );
  }
  return result.data;
}

/** Alias for parseBody when validating query params or params */
export const validateSchema = parseBody;
export const parseQuery = parseBody;

