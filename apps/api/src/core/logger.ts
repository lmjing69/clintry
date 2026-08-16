import pino from 'pino';
import { config } from './config.js';

/**
 * PHI redaction allowlist.
 *
 * Pino redacts the listed paths from every JSON log line.
 * The rule: if a field could identify a patient or contain clinical content,
 * it must be listed here. Add conservatively — a missed redaction is a
 * data-protection incident.
 */
const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'body.password',
  'body.currentPassword',
  'body.newPassword',
  'body.confirmNewPassword',
  'body.mfaSecret',
  'body.totp',
  'body.token',
  // Identity fields
  'body.name',
  'body.phone',
  'body.credential',
  'body.email',
  // Patient demographic fields
  'body.dateOfBirth',
  'body.bloodGroup',
  'body.allergies',
  'body.emergencyContactPhone',
  'body.emergencyContactName',
  'body.address',
  // Clinical content — never in logs
  'body.complaint',
  'body.findings',
  'body.diagnosis',
  'body.advice',
  'body.generalNotes',
  'body.notes',
  'res.body',
];

export const logger = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: REDACTED_PATHS,
    censor: '[REDACTED]',
  },
  // Pretty-print in development; structured JSON in production/test.
  ...(config.NODE_ENV === 'development' && {
    transport: {
      target: 'pino-pretty',
      options: { colorize: true, ignore: 'pid,hostname' },
    },
  }),
  base: {
    env: config.NODE_ENV,
    service: 'clintry-api',
  },
});

export type Logger = typeof logger;
