import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getChat, getConversations } from '@/src/lib/data/messages';
import { CANNOT_MESSAGE } from '@/src/lib/messages';
import MessagesView from '@/src/components/dashboard/messages/messages-view';

interface PageProps {
  searchParams: Promise<{ with?: string | string[]; booking?: string | string[] }>;
}

export default async function MessagesPage({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role === 'ADMIN') redirect('/dashboard');

  const { with: partnerId, booking } = await searchParams;
  const [conversations, chat] = await Promise.all([
    getConversations(user.id),
    typeof partnerId === 'string'
      ? getChat(user, partnerId, typeof booking === 'string' ? booking : undefined)
      : null,
  ]);

  return (
    <div className="space-y-4 max-md:-mx-3">
      <div>
        <h1 className="text-xl font-bold text-[var(--dash-text)]">Messages</h1>
        <p className="mt-0.5 text-sm text-[var(--dash-text-muted)]">
          Your conversations with {user.role === 'CLIENT' ? 'providers' : 'clients'}
        </p>
      </div>
      {partnerId && !chat && (
        <p role="alert" className="text-sm text-red-600">{CANNOT_MESSAGE}</p>
      )}
      <MessagesView
        conversations={conversations}
        chat={chat}
        currentUserId={user.id}
        isClient={user.role === 'CLIENT'}
      />
    </div>
  );
}
