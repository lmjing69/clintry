import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'crypto';
import { logger } from '../core/logger.js';
import { config } from '../core/config.js';
import { AppError } from '../core/errors.js';
import type { ApiErrorBody } from '@clintry/shared';

// Routes
import { authRouter } from '../modules/auth/auth.router.js';
import { patientRouter } from '../modules/patients/patient.router.js';
import { doctorRouter } from '../modules/doctors/doctor.router.js';
import { departmentRouter } from '../modules/departments/department.router.js';
import { availabilityRouter } from '../modules/availability/availability.router.js';
import { appointmentRouter } from '../modules/appointments/appointment.router.js';
import { queueRouter } from '../modules/queue/queue.router.js';
import { consultationRouter } from '../modules/consultations/consultation.router.js';
import { prescriptionRouter } from '../modules/prescriptions/prescription.router.js';
import { notificationRouter } from '../modules/notifications/notification.router.js';
import { waitlistRouter } from '../modules/waitlist/waitlist.router.js';
import { adminRouter } from '../modules/admin/admin.router.js';
import { aiRouter } from '../modules/ai/ai.router.js';
import { openapiRouter } from './openapi.js';

export function createApp() {

  const app = express();

  // ── Security headers ────────────────────────────────────────────────────
  app.use(
    helmet({
      contentSecurityPolicy: config.NODE_ENV === 'production',
      hsts: config.NODE_ENV === 'production',
    }),
  );

  app.set('trust proxy', 1); // behind a reverse proxy in prod

  // ── CORS ─────────────────────────────────────────────────────────────────
  app.use(
    cors({
      origin: config.WEB_ORIGIN,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );

  // ── Request parsing ───────────────────────────────────────────────────────
  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  // ── HTTP logging ──────────────────────────────────────────────────────────
  app.use(
    pinoHttp({
      logger,
      genReqId: () => randomUUID(),
      // Never log bodies — PHI can arrive in request or response bodies.
      serializers: {
        req: (req) => ({
          id: req.id,
          method: req.method,
          url: req.url.split('?')[0], // strip query params in case they carry PHI
        }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  // ── Health ────────────────────────────────────────────────────────────────
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', env: config.NODE_ENV, ts: new Date().toISOString() });
  });

  // ── API routes ────────────────────────────────────────────────────────────
  app.use('/api/auth', authRouter);
  app.use('/api/patients', patientRouter);
  app.use('/api/doctors', doctorRouter);
  app.use('/api/departments', departmentRouter);
  app.use('/api/availability', availabilityRouter);
  app.use('/api/appointments', appointmentRouter);
  app.use('/api/queue', queueRouter);
  app.use('/api/consultations', consultationRouter);
  app.use('/api/prescriptions', prescriptionRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/waitlist', waitlistRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/docs', openapiRouter);


  // ── 404 ───────────────────────────────────────────────────────────────────
  app.use((_req: Request, res: Response) => {
    const requestId = (_req as any).id ?? randomUUID();
    const body: ApiErrorBody = {
      error: { code: 'NOT_FOUND', message: 'Route not found', requestId },
    };
    res.status(404).json(body);
  });

  // ── Global error handler ──────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const requestId = (req as any).id ?? randomUUID();

    if (err instanceof AppError) {
      if (!err.isOperational || err.statusCode >= 500) {
        logger.error({ err, requestId }, 'application error');
      } else {
        logger.warn({ code: err.code, requestId }, err.message);
      }

      const body: ApiErrorBody = {
        error: {
          code: err.code,
          message: err.message,
          requestId,
          ...(err.fields ? { fields: err.fields } : {}),
        },
      };
      return res.status(err.statusCode).json(body);
    }

    // Unexpected / programming error — never surface internal detail.
    logger.error({ err, requestId }, 'unhandled error');
    const body: ApiErrorBody = {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on our end.',
        requestId,
      },
    };
    return res.status(500).json(body);
  });

  return app;
}
