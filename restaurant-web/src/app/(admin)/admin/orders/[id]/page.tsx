import { OrderReceiptPage } from '@/features/orders/components/order-receipt-page';

export default async function Page({ params }: PageProps<'/admin/orders/[id]'>) {
  const { id } = await params;
  return <OrderReceiptPage id={id} mode="admin" />;
}
