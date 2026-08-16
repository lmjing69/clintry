import { Router, type Request, type Response } from 'express';

export const openapiRouter = Router();

/**
 * GET /api/docs/openapi.json — OpenAPI 3.0 API Specification metadata
 */
openapiRouter.get('/openapi.json', (_req: Request, res: Response) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Clintry API',
      version: '0.1.0',
      description: 'Doctor Appointment Management System API (DPDP Act 2023 compliant)',
    },
    paths: {
      '/api/auth/login': { post: { summary: 'Staff & Patient Authentication' } },
      '/api/auth/register': { post: { summary: 'Patient Self-Registration' } },
      '/api/appointments': {
        get: { summary: 'List Appointments' },
        post: { summary: 'Book Appointment' },
      },
      '/api/availability/slots': { get: { summary: 'Compute Available Time Slots' } },
      '/api/queue': { get: { summary: 'Doctor Daily Queue' } },
      '/api/consultations': { post: { summary: 'Record Consultation Notes' } },
      '/api/prescriptions': { post: { summary: 'Issue Digital Prescription' } },
      '/api/patients/me/erasure': { post: { summary: 'DPDP Data Principal Erasure Request' } },
    },
  });
});
