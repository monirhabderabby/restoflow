import { OrderReceiptPage } from '@/features/orders/components/order-receipt-page';

/** `?sold=1` = arrived straight from checkout: show "New sale" first. */
export default async function Page({ params, searchParams }: PageProps<'/counter/orders/[id]'>) {
  const [{ id }, { sold }] = await Promise.all([params, searchParams]);
  return <OrderReceiptPage id={id} mode="counter" justSold={sold === '1'} />;
}
