import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { JoinWaitlistSchema } from '@clintry/shared';
import { authenticate } from '../auth/auth.middleware.js';
import { UnprocessableError } from '../../core/errors.js';
import { parseBody } from '../../http/validate.js';
import * as waitlistService from './waitlist.service.js';

export const waitlistRouter = Router();


function param(req: Request, name: string): string {
  return String(req.params[name]);
}

waitlistRouter.use(authenticate);

/** POST /api/waitlist/join — Join doctor/department waitlist */
waitlistRouter.post('/join', async (req: Request, res: Response) => {
  const body = parseBody(JoinWaitlistSchema, req.body);
  const entry = await waitlistService.joinWaitlist(body, req.actor, req.ip);
  res.status(201).json({ waitlistEntry: entry });
});

/** POST /api/waitlist/claim — Claim an offered waitlist slot token */
waitlistRouter.post('/claim', async (req: Request, res: Response) => {
  const { claimToken } = req.body;
  if (!claimToken) {
    throw new UnprocessableError('MALFORMED_REQUEST', 'claimToken is required');
  }
  const appointment = await waitlistService.claimWaitlistSlot(claimToken, req.actor, req.ip);
  res.status(201).json({ appointment });
});

/** POST /api/waitlist/:id/cancel — Cancel a waitlist entry */
waitlistRouter.post('/:id/cancel', async (req: Request, res: Response) => {
  const waitlistEntry = await waitlistService.cancelWaitlistEntry(param(req, 'id'), req.actor, req.ip);
  res.json({ waitlistEntry });
});

/** GET /api/waitlist/my-entries — View logged-in patient's active waitlist entries */
waitlistRouter.get('/my-entries', async (req: Request, res: Response) => {
  const entries = await waitlistService.getPatientWaitlistEntries(req.actor);
  res.json({ waitlistEntries: entries });
});
