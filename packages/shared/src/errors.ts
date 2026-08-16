/**
 * Error taxonomy shared by API and web.
 *
 * The API returns a single consistent envelope and the web client switches on
 * `code`, never on the human-readable message. Adding a code here is the only
 * way a new failure mode becomes expressible.
 */

export const ERROR_CODES = {
  // 400
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  MALFORMED_REQUEST: 'MALFORMED_REQUEST',

  // 401
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  MFA_REQUIRED: 'MFA_REQUIRED',
  MFA_INVALID: 'MFA_INVALID',

  // 403
  FORBIDDEN: 'FORBIDDEN',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',

  // 404
  NOT_FOUND: 'NOT_FOUND',

  // 409
  CONFLICT: 'CONFLICT',
  /** The doctor (or patient) already has an overlapping appointment. */
  SLOT_TAKEN: 'SLOT_TAKEN',
  EMAIL_IN_USE: 'EMAIL_IN_USE',
  PHONE_IN_USE: 'PHONE_IN_USE',
  /** Attempted an appointment status change the state machine disallows. */
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  /** Medical records are append-only; direct mutation was attempted. */
  RECORD_IMMUTABLE: 'RECORD_IMMUTABLE',

  // 422
  SLOT_UNAVAILABLE: 'SLOT_UNAVAILABLE',
  OUTSIDE_AVAILABILITY: 'OUTSIDE_AVAILABILITY',
  DOCTOR_ON_LEAVE: 'DOCTOR_ON_LEAVE',
  CANCELLATION_WINDOW_PASSED: 'CANCELLATION_WINDOW_PASSED',
  BOOKING_IN_PAST: 'BOOKING_IN_PAST',

  // 429
  RATE_LIMITED: 'RATE_LIMITED',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',

  // 500+
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/** A single field-level validation problem. */
export interface FieldError {
  path: string;
  message: string;
}

/**
 * The only shape the API ever returns for a failure.
 *
 * `message` is safe to show a user and MUST NOT contain PHI or internal detail.
 * `requestId` correlates with server logs for support.
 */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    fields?: FieldError[];
    requestId: string;
  };
}

export const ERROR_STATUS: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  MALFORMED_REQUEST: 400,

  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  TOKEN_EXPIRED: 401,
  MFA_REQUIRED: 401,
  MFA_INVALID: 401,

  FORBIDDEN: 403,
  CONSENT_REQUIRED: 403,
  ACCOUNT_SUSPENDED: 403,

  NOT_FOUND: 404,

  CONFLICT: 409,
  SLOT_TAKEN: 409,
  EMAIL_IN_USE: 409,
  PHONE_IN_USE: 409,
  INVALID_STATE_TRANSITION: 409,
  RECORD_IMMUTABLE: 409,

  SLOT_UNAVAILABLE: 422,
  OUTSIDE_AVAILABILITY: 422,
  DOCTOR_ON_LEAVE: 422,
  CANCELLATION_WINDOW_PASSED: 422,
  BOOKING_IN_PAST: 422,

  RATE_LIMITED: 429,
  ACCOUNT_LOCKED: 429,

  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

/** Default user-facing copy. Deliberately vague where leaking detail would help an attacker. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: 'Some of the information provided is not valid.',
  MALFORMED_REQUEST: 'The request could not be understood.',

  UNAUTHENTICATED: 'Please sign in to continue.',
  INVALID_CREDENTIALS: 'The credentials provided are incorrect.',
  TOKEN_EXPIRED: 'Your session has expired. Please sign in again.',
  MFA_REQUIRED: 'A verification code is required.',
  MFA_INVALID: 'That verification code is not valid.',

  FORBIDDEN: 'You do not have access to this resource.',
  CONSENT_REQUIRED: 'Consent is required before continuing.',
  ACCOUNT_SUSPENDED: 'This account is not currently active.',

  NOT_FOUND: 'The requested resource was not found.',

  CONFLICT: 'This action conflicts with the current state.',
  SLOT_TAKEN: 'That appointment slot has just been taken. Please choose another.',
  EMAIL_IN_USE: 'That email address cannot be used.',
  PHONE_IN_USE: 'That phone number cannot be used.',
  INVALID_STATE_TRANSITION: 'That change is not allowed from the appointment’s current state.',
  RECORD_IMMUTABLE: 'This record is signed and cannot be edited. Add an amendment instead.',

  SLOT_UNAVAILABLE: 'That slot is not available.',
  OUTSIDE_AVAILABILITY: 'The selected time is outside the doctor’s available hours.',
  DOCTOR_ON_LEAVE: 'The doctor is not available on the selected date.',
  CANCELLATION_WINDOW_PASSED: 'It is too late to cancel online. Please contact the clinic.',
  BOOKING_IN_PAST: 'Appointments cannot be booked in the past.',

  RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
  ACCOUNT_LOCKED: 'This account is temporarily locked. Please try again later.',

  INTERNAL_ERROR: 'Something went wrong on our end.',
  SERVICE_UNAVAILABLE: 'The service is temporarily unavailable.',
};
