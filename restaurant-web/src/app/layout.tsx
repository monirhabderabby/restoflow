import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Bricolage_Grotesque, Geist, Geist_Mono, Hind_Siliguri } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { BootScreen } from '@/features/tenant/boot-screen';
import { loadBranding, TenantBoot } from '@/features/tenant/tenant-boot';
import { QueryProvider } from '@/providers/query-provider';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'], display: 'swap' });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'], display: 'swap' });
const bricolage = Bricolage_Grotesque({
  variable: '--font-bricolage',
  subsets: ['latin'],
  weight: ['600', '700'],
  display: 'swap',
});
const hind = Hind_Siliguri({
  variable: '--font-hind',
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const branding = await loadBranding();
  if (!branding) return { title: 'Restoflow' };
  return { title: branding.name, description: branding.slogan ?? undefined, icons: { icon: branding.logoUrl } };
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} ${hind.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><QueryProvider>
          <Suspense fallback={<BootScreen />}>
            <TenantBoot>{children}</TenantBoot>
          </Suspense>
        </QueryProvider>
        <Toaster />
      </body>
    </html>
  );
}
