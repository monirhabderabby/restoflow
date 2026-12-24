import type { Request, Response } from 'express';
import { getCtx } from '../../lib/context.js';
import type { FinanceSummaryQuery } from './finance.schemas.js';
import * as service from './finance.service.js';

export async function summary(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as FinanceSummaryQuery;
  res.json({ data: await service.financeSummary(getCtx(req), query) });
}
