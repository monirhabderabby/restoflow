import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaymentSheet } from './payment-sheet';

afterEach(cleanup);

function renderSheet(props: Partial<Parameters<typeof PaymentSheet>[0]> = {}) {
  const onConfirm = vi.fn();
  render(<PaymentSheet open onOpenChange={() => undefined} total={114150} pending={false} error={null} onConfirm={onConfirm} {...props} />);
  return { onConfirm, confirm: () => screen.getByRole('button', { name: /^Confirm/ }) };
}

describe('PaymentSheet', () => {
  it('Confirm is disabled until the rows add up to the total exactly', () => {
    const { confirm, onConfirm } = renderSheet();
    expect(confirm()).toBeDisabled();
    expect(screen.getByTestId('remaining')).toHaveTextContent('৳1,141.50');
    fireEvent.change(screen.getByLabelText('Cash amount in taka'), { target: { value: '1000' } });
    expect(confirm()).toBeDisabled();
    expect(screen.getByTestId('remaining')).toHaveTextContent('৳141.50');
    fireEvent.click(screen.getByRole('button', { name: 'Fill remaining with bKash' }));
    expect(screen.getByLabelText('bKash amount in taka')).toHaveValue('141.50');
    expect(screen.getByTestId('remaining')).toHaveTextContent('৳0.00');
    expect(confirm()).toBeEnabled();
    fireEvent.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith([
      { method: 'CASH', amount: 100000 },
      { method: 'BKASH', amount: 14150 },
    ]);
  });

  it('over-payment and invalid amounts keep Confirm disabled', () => {
    const { confirm } = renderSheet({ total: 10000 });
    fireEvent.change(screen.getByLabelText('Cash amount in taka'), { target: { value: '100.01' } });
    expect(screen.getByText('Over by')).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Cash amount in taka'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Card amount in taka'), { target: { value: '1.234' } });
    expect(screen.getByRole('alert')).toHaveTextContent('up to 2 decimals');
    expect(confirm()).toBeDisabled();
  });

  it('while saving, Confirm is disabled (no double submit) and errors are shown', () => {
    renderSheet({ total: 10000, pending: true, error: 'The till is busy. Press Confirm again.' });
    expect(screen.getByRole('button', { name: 'Saving sale…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Confirm/ })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('The till is busy');
  });
});
