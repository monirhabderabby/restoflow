import type { LucideIcon } from 'lucide-react';
import { EmptyState } from './empty-state';

/** Shell placeholder; replaced by the feature task named in `task`. */
export function PlaceholderPage({ title, icon, task }: { title: string; icon: LucideIcon; task: string }) {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-[28px] font-bold leading-[34px]">{title}</h1>
      </div>
      <EmptyState icon={icon} title={`${title} is coming soon`} description={`This screen is delivered in ${task}.`} />
    </>
  );
}
