import { redirect } from 'next/navigation';
import { Toaster } from 'sonner';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getInbox } from '@/src/lib/data';
import { InboxProvider } from '@/src/components/dashboard/inbox-provider';
import Sidebar from '@/src/components/dashboard/sidebar';
import DashboardNavbar from '@/src/components/dashboard/navbar';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login');
  }

  return (
    <div className="flex h-screen bg-[var(--dash-bg)] overflow-hidden">
      <InboxProvider initial={await getInbox(user.id)}>
        <Sidebar user={user} />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <DashboardNavbar user={user} />

          <main className="app-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-6 pb-20">
            {children}
          </main>
        </div>
      </InboxProvider>
      <Toaster richColors position="top-center" />
    </div>
  );
}
