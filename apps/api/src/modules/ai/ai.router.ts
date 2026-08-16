import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import { ValidationError, UnprocessableError } from '../../core/errors.js';
import * as aiService from './ai.service.js';

export const aiRouter = Router();

const ChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().min(1).max(2000),
});

const ChatInputSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1),
});

const ConfirmProposalSchema = z.object({
  patientProfileId: z.string().optional(),
  doctorProfileId: z.string().min(1),
  departmentId: z.string().min(1),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  notes: z.string().optional(),
});

function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i: z.ZodIssue) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

aiRouter.use(authenticate);

/** POST /api/ai/chat — Process an AI assistant chat turn */
aiRouter.post('/chat', async (req: Request, res: Response) => {
  const body = parseBody(ChatInputSchema, req.body);
  const response = await aiService.processChatTurn(body.messages, req.actor, req.ip);
  res.json(response);
});

/** POST /api/ai/confirm-proposal — Confirm and book an AI-proposed appointment */
aiRouter.post('/confirm-proposal', async (req: Request, res: Response) => {
  const proposal = parseBody(ConfirmProposalSchema, req.body);
  const appointment = await aiService.confirmAiProposal(proposal, req.actor, req.ip);
  res.status(201).json({ appointment });
});
