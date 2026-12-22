import { AdminTablesView } from '@/features/tables/components/tables-view';

/** `?branchId=` preselects the branch. */
export default async function Page({ searchParams }: PageProps<'/admin/tables'>) {
  const { branchId } = await searchParams;
  return <AdminTablesView initialBranchId={typeof branchId === 'string' ? branchId : undefined} />;
}
