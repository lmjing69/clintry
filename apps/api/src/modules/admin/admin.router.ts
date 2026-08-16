import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import { ValidationError } from '../../core/errors.js';
import * as adminService from './admin.service.js';

export const adminRouter = Router();

function parseDateRange(req: Request): { from: Date; to: Date } {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const fromStr = req.query.from as string | undefined;
  const toStr = req.query.to as string | undefined;

  const from = fromStr ? new Date(fromStr) : thirtyDaysAgo;
  const to = toStr ? new Date(toStr) : now;

  if (isNaN(from.getTime()) || isNaN(to.getTime())) {
    throw new ValidationError([{ path: 'from/to', message: 'Invalid ISO date string' }]);
  }

  return { from, to };
}

adminRouter.use(authenticate);

/** GET /api/admin/analytics/overview — High-level operational metrics */
adminRouter.get('/analytics/overview', async (req: Request, res: Response) => {
  const { from, to } = parseDateRange(req);
  const metrics = await adminService.getOverviewMetrics(from, to, req.actor);
  res.json({ metrics });
});

/** GET /api/admin/analytics/departments — Department demand breakdown */
adminRouter.get('/analytics/departments', async (req: Request, res: Response) => {
  const { from, to } = parseDateRange(req);
  const departments = await adminService.getDepartmentDemand(from, to, req.actor);
  res.json({ departments });
});

/** GET /api/admin/analytics/doctors — Doctor workload and utilization ratios */
adminRouter.get('/analytics/doctors', async (req: Request, res: Response) => {
  const { from, to } = parseDateRange(req);
  const doctors = await adminService.getDoctorUtilization(from, to, req.actor);
  res.json({ doctors });
});

/** GET /api/admin/analytics/wait-time-accuracy — Wait-time estimator accuracy report */
adminRouter.get('/analytics/wait-time-accuracy', async (req: Request, res: Response) => {
  const { from, to } = parseDateRange(req);
  const waitTime = await adminService.getWaitTimeAccuracy(from, to, req.actor);
  res.json({ waitTime });
});

/** GET /api/admin/analytics/export — Download CSV aggregate report */
adminRouter.get('/analytics/export', async (req: Request, res: Response) => {
  const { from, to } = parseDateRange(req);
  const reportType = (req.query.type as 'overview' | 'departments' | 'doctors' | 'wait-time') || 'overview';

  const csvData = await adminService.exportAnalyticsCsv(reportType, from, to, req.actor);

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${reportType}_analytics_${Date.now()}.csv"`);
  res.send(csvData);
});
