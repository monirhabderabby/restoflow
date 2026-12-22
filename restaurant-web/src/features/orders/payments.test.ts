import { describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, fillRemaining, summarise } from './payments';

describe('summarise (remaining amount)', () => {
  it('nothing entered: everything remains; cannot confirm', () => {
    expect(summarise(114150, EMPTY_DRAFT)).toMatchObject({ paid: 0, remaining: 114150, canConfirm: false });
  });
  it('exact CASH + BKASH split confirms, in poisha with no float drift', () => {
    const s = summarise(114150, { ...EMPTY_DRAFT, CASH: '1000', BKASH: '141.50' });
    expect(s).toMatchObject({ paid: 114150, remaining: 0, canConfirm: true });
    expect(s.payments).toEqual([
      { method: 'CASH', amount: 100000 },
      { method: 'BKASH', amount: 14150 },
    ]);
    expect(summarise(30, { ...EMPTY_DRAFT, CASH: '0.1', CARD: '0.2' })).toMatchObject({ remaining: 0, canConfirm: true });
  });
  it('under- and over-payment cannot confirm; over-payment is negative remaining', () => {
    expect(summarise(10000, { ...EMPTY_DRAFT, CASH: '99.99' })).toMatchObject({ remaining: 1, canConfirm: false });
    expect(summarise(10000, { ...EMPTY_DRAFT, CASH: '100.01' })).toMatchObject({ remaining: -1, canConfirm: false });
  });

  it('nothing due (advance covers the bill): confirm with no rows, but not with an extra payment', () => {
    expect(summarise(0, EMPTY_DRAFT)).toMatchObject({ remaining: 0, payments: [], canConfirm: true });
    expect(summarise(0, { ...EMPTY_DRAFT, CASH: '10' })).toMatchObject({ remaining: -1000, canConfirm: false });
  });
  it('an invalid row blocks confirm even if the valid rows add up; zero rows are ignored', () => {
    expect(summarise(10000, { ...EMPTY_DRAFT, CASH: '100', CARD: '1.234' })).toMatchObject({ invalid: ['CARD'], canConfirm: false });
    expect(summarise(10000, { ...EMPTY_DRAFT, CASH: '100', CARD: '0' })).toMatchObject({ payments: [{ method: 'CASH', amount: 10000 }], canConfirm: true });
  });
});

describe('fillRemaining', () => {
  it('puts the unpaid rest into the chosen row', () => {
    const d = fillRemaining(114150, { ...EMPTY_DRAFT, CASH: '1000' }, 'BKASH');
    expect(d.BKASH).toBe('141.50');
    expect(summarise(114150, d).canConfirm).toBe(true);
  });
  it('replaces the chosen row instead of adding to it; clears it when nothing is left', () => {
    expect(fillRemaining(10000, { ...EMPTY_DRAFT, CASH: '30' }, 'CASH').CASH).toBe('100.00');
    expect(fillRemaining(10000, { ...EMPTY_DRAFT, CASH: '100', CARD: '5' }, 'CARD').CARD).toBe('');
  });
});
