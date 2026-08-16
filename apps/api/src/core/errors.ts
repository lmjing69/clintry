import {
  type ErrorCode,
  type FieldError,
  ERROR_STATUS,
  ERROR_MESSAGES,
} from '@clintry/shared';

/**
 * Base application error. All domain-layer throws should be one of these
 * subclasses so the error-handling middleware can translate them cleanly
 * without catching things it doesn't own.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly fields?: FieldError[];
  /** When true, the error is logged at warn level instead of error. */
  readonly isOperational: boolean;

  constructor(
    code: ErrorCode,
    message?: string,
    options?: { fields?: FieldError[]; isOperational?: boolean },
  ) {
    super(message ?? ERROR_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = ERROR_STATUS[code];
    this.fields = options?.fields;
    this.isOperational = options?.isOperational ?? true;
    Error.captureStackTrace(this, this.constructor);
  }
}

// Convenience subclasses — import these in service/controller code.

export class NotFoundError extends AppError {
  constructor(resource = 'resource') {
    super('NOT_FOUND', `${resource} not found`);
    this.name = 'NotFoundError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message?: string) {
    super('FORBIDDEN', message);
    this.name = 'ForbiddenError';
  }
}

export class UnauthenticatedError extends AppError {
  constructor() {
    super('UNAUTHENTICATED');
    this.name = 'UnauthenticatedError';
  }
}

export class ConflictError extends AppError {
  constructor(code: ErrorCode = 'CONFLICT', message?: string) {
    super(code, message);
    this.name = 'ConflictError';
  }
}

export class SlotTakenError extends AppError {
  constructor() {
    super('SLOT_TAKEN');
    this.name = 'SlotTakenError';
  }
}

export class ValidationError extends AppError {
  constructor(fields: FieldError[]) {
    super('VALIDATION_FAILED', 'Validation failed', { fields });
    this.name = 'ValidationError';
  }
}

export class UnprocessableError extends AppError {
  constructor(code: ErrorCode, message?: string) {
    super(code, message);
    this.name = 'UnprocessableError';
  }
}

export class InvalidStateTransitionError extends AppError {
  constructor(from: string, to: string) {
    super('INVALID_STATE_TRANSITION', `Cannot transition from ${from} to ${to}`);
    this.name = 'InvalidStateTransitionError';
  }
}
