import { PageHeader } from '@/components/shared/page-header';
import { CutoffForm } from '@/features/settings/components/cutoff-form';

export default function Page() {
  return (
    <>
      <PageHeader title="Settings" description="Restaurant-wide preferences." />
      <CutoffForm />
    </>
  );
}
