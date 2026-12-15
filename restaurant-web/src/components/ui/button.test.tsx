import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './button';
import { cn } from '@/lib/utils';

describe('foundation', () => {
  it('renders a Button using token classes', () => {
    render(<Button>Charge</Button>);
    const btn = screen.getByRole('button', { name: 'Charge' });
    expect(btn).toBeInTheDocument();
    expect(btn.className).toContain('bg-primary');
  });

  it('cn merges conflicting tailwind classes', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
  });
});
