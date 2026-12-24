'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import * as api from './api';

/** Sales happen on other devices, so figures are always refetched when a screen opens. */
export const useFinanceSummary = (query: api.FinanceQuery) =>
  useQuery({
    queryKey: ['finance', 'summary', query],
    queryFn: () => api.getSummary(query),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
