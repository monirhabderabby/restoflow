import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TenantLogo } from '@/components/shared/tenant-logo';
import { TenantProvider, useTenant } from './tenant-provider';
import { TenantUnavailable } from './tenant-unavailable';

function Probe() {
  const t = useTenant();
  return (
    <div>
      <h1>{t.name}</h1>
      <p>{t.slogan}</p>
      <p>{t.hqAddress}</p>
    </div>
  );
}

describe('tenant branding', () => {
  it('provides name, slogan and HQ to descendants', () => {
    render(
      <TenantProvider branding={{ name: 'Pizza Palace', logoUrl: 'https://x/logo.png', hqAddress: '1 Gulshan Ave', slogan: 'Hot & fast' }}>
        <Probe />
      </TenantProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Pizza Palace' })).toBeInTheDocument();
    expect(screen.getByText('Hot & fast')).toBeInTheDocument();
    expect(screen.getByText('1 Gulshan Ave')).toBeInTheDocument();
  });
  it('throws when used without a provider', () => {
    expect(() => render(<Probe />)).toThrow(/TenantProvider/);
  });
  it('shows the unavailable page when branding failed to load', () => {
    render(<TenantUnavailable />);
    expect(screen.getByRole('heading', { name: /isn.t available/i })).toBeInTheDocument();
  });
  it('falls back to initials without a logo', () => {
    render(<TenantLogo name="Pizza Palace" />);
    expect(screen.getByText('PI')).toBeInTheDocument();
  });
});
