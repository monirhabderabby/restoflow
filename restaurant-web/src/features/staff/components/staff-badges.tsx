import { CircleOffIcon, KeyRoundIcon, UserIcon } from 'lucide-react';
import { StatusBadge } from '@/components/shared/status-badge';
import type { Staff } from '../api';

/** Type + login + active state, always icon + label (never colour only). */
export function StaffBadges({ staff }: { staff: Pick<Staff, 'type' | 'isActive' | 'canLogIn'> }) {
  return (
    <div className="flex flex-wrap gap-1">
      {staff.type === 'COUNTER' ? (
        <StatusBadge icon={KeyRoundIcon} label={staff.canLogIn ? 'Counter · Can log in' : 'Counter'} tone="tamarind" />
      ) : (
        <StatusBadge icon={UserIcon} label="General" tone="muted" />
      )}
      {!staff.isActive && <StatusBadge icon={CircleOffIcon} label="Inactive" tone="warn" />}
    </div>
  );
}
