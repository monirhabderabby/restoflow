import type { BranchStatus } from '@/features/branches/api';
import type { PaymentMethod } from '@/features/orders/api';
import { api } from '@/lib/api-client';

export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

export type FinanceSummary = {
  range: { from: string; to: string; date: string; label: string; cutoffHour: number };
  branchScope: string;
  grossPaidSales: number;
  orderCount: number;
  averageOrderValue: number;
  paymentTotals: Record<PaymentMethod, number>;
  /** Σ paymentTotals + advanceCreditsApplied = grossPaidSales (Q-001). */
  advanceCreditsApplied: number;
  voided: { count: number; total: number };
  refunded: { count: number; total: number };
  bookingFees: { ADVANCE: number; CHARGE: number; total: number };
  perBranch: { branchId: string; name: string; status: BranchStatus; grossPaidSales: number; orderCount: number }[];
};

/** No `date` = today's business day, decided by the server. */
export type FinanceQuery = { branchId: string; period: Period; date?: string };

export const getSummary = ({ branchId, period, date }: FinanceQuery) =>
  api<FinanceSummary>(`/finance/summary?${new URLSearchParams({ branchId, period, ...(date ? { date } : {}) }).toString()}`);
