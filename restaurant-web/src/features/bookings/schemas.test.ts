import { describe, expect, it } from 'vitest';
import { bookingFormSchema, emptyBookingForm, toCreateBody, toUpdateBody, type BookingFormValues } from './schemas';

const valid: BookingFormValues = {
  ...emptyBookingForm('2026-12-22', 'table1', '19:00'),
  customerName: ' Karim ',
  customerPhone: '01711-000000',
};

describe('booking form', () => {
  it('requires table, start, name and a valid phone', () => {
    const r = bookingFormSchema.safeParse({ ...valid, tableId: '', start: '', customerName: ' ', customerPhone: 'call me' });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['tableId', 'start', 'customerName', 'customerPhone']));
  });

  it('a fee needs a positive taka amount', () => {
    expect(bookingFormSchema.safeParse({ ...valid, feeType: 'ADVANCE', feeAmount: '' }).success).toBe(false);
    expect(bookingFormSchema.safeParse({ ...valid, feeType: 'ADVANCE', feeAmount: '0' }).success).toBe(false);
    expect(bookingFormSchema.safeParse({ ...valid, feeType: 'CHARGE', feeAmount: '250.50' }).success).toBe(true);
    expect(bookingFormSchema.safeParse({ ...valid, feeType: 'NONE', feeAmount: 'junk' }).success).toBe(true);
  });

  it('party size is optional, 1–500', () => {
    expect(bookingFormSchema.safeParse({ ...valid, partySize: '0' }).success).toBe(false);
    expect(bookingFormSchema.safeParse({ ...valid, partySize: '6' }).success).toBe(true);
  });

  it('create body: poisha fee, trimmed text, optional fields left out', () => {
    expect(toCreateBody(valid, 4)).toEqual({
      tableId: 'table1',
      customerName: 'Karim',
      customerPhone: '01711-000000',
      startAt: '2026-12-22T19:00:00+06:00',
    });
    expect(
      toCreateBody({ ...valid, end: '21:00', partySize: '4', feeType: 'ADVANCE', feeAmount: '500', notes: ' Cake ' }, 4),
    ).toMatchObject({ endAt: '2026-12-22T21:00:00+06:00', partySize: 4, fee: { type: 'ADVANCE', amount: 50000 }, notes: 'Cake' });
  });

  it('update body: no fee, empty end → 90 minutes, cleared fields → null', () => {
    const body = toUpdateBody(valid, 4);
    expect(body).not.toHaveProperty('fee');
    expect(body).toMatchObject({ startAt: '2026-12-22T19:00:00+06:00', partySize: null, notes: null });
    expect(new Date(body.endAt ?? '').toISOString()).toBe('2026-12-22T14:30:00.000Z');
  });
});
