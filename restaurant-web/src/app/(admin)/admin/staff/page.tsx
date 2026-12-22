import { StaffView } from '@/features/staff/components/staff-view';
import { EdgeStoreProvider } from '@/lib/edgestore';

/** `?branchId=` preselects the branch filter (linked from the Branches page staff count). */
export default async function Page({ searchParams }: PageProps<'/admin/staff'>) {
  const { branchId } = await searchParams;
  return (
    // Only this page uploads (staff avatars), so only it initialises EdgeStore.
    <EdgeStoreProvider>
      <StaffView initialBranchId={typeof branchId === 'string' ? branchId : undefined} />
    </EdgeStoreProvider>
  );
}
