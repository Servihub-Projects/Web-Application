import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { countNotifications, getNotifications } from '@/src/lib/data';
import NotificationsView from '@/src/components/dashboard/notifications/notifications-view';

const PAGE_SIZE = 20;

interface PageProps {
  searchParams: Promise<{ page?: string }>;
}

export default async function NotificationsPage({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { total, unread } = await countNotifications(user.id);
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const requestedPage = Math.trunc(Number((await searchParams).page)) || 1;
  const page = Math.min(Math.max(requestedPage, 1), pages);
  const notifications = await getNotifications(user.id, { page, pageSize: PAGE_SIZE });

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-[var(--dash-text)]">Notifications</h1>
        <p className="text-sm text-[var(--dash-text-muted)] mt-0.5">
          {unread > 0 ? `You have ${unread} unread notification${unread !== 1 ? 's' : ''}.` : 'All caught up!'}
        </p>
      </div>

      <NotificationsView notifications={notifications} />

      {pages > 1 && (
        <nav aria-label="Notification pages" className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={`?page=${page - 1}`} className="font-medium text-orange-600">Newer</Link>
          ) : (
            <span />
          )}
          <span className="text-[var(--dash-text-muted)]">Page {page} of {pages}</span>
          {page < pages ? (
            <Link href={`?page=${page + 1}`} className="font-medium text-orange-600">Older</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
