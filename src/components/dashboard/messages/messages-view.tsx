'use client';

import { useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessageSquare } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { Chat, ConversationSummary } from '@/src/lib/types';
import { useInbox } from '../inbox-provider';
import EmptyState from '../shared/empty-state';
import { ChatPanel } from './chat-panel';
import { ConversationList } from './conversation-list';

interface MessagesViewProps {
  conversations: ConversationSummary[];
  chat: Chat | null;
  currentUserId: string;
  isClient: boolean;
}

export default function MessagesView({ conversations, chat, currentUserId, isClient }: MessagesViewProps) {
  const router = useRouter();
  const requestedBooking = useSearchParams().get('booking');
  const { unreadMessages } = useInbox().inbox;
  const shownUnread = useRef(unreadMessages);

  // The list is rendered on the server, so it is reloaded when polling finds a change.
  useEffect(() => {
    if (shownUnread.current === unreadMessages) return;
    shownUnread.current = unreadMessages;
    router.refresh();
  }, [router, unreadMessages]);

  if (conversations.length === 0 && !chat) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="No conversations yet"
        description={
          isClient
            ? 'Open a provider’s profile and choose Message to start a chat.'
            : 'You can message clients once you have sent them a proposal or have a booking with them.'
        }
      />
    );
  }

  return (
    <div className="card flex h-[calc(100dvh-15rem)] min-h-[420px] overflow-hidden shadow-sm">
      <ConversationList
        conversations={conversations}
        activeUserId={chat?.otherUser.id ?? null}
        className={cn(
          'min-h-0 w-full flex-col border-[var(--dash-border)] md:flex md:w-72 md:flex-shrink-0 md:border-r',
          chat ? 'hidden' : 'flex'
        )}
      />

      <div className={cn('min-h-0 min-w-0 flex-1 flex-col md:flex', chat ? 'flex' : 'hidden')}>
        {chat ? (
          <ChatPanel
            key={`${chat.otherUser.id}:${requestedBooking}`}
            chat={chat}
            currentUserId={currentUserId}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
            <MessageSquare size={28} className="text-[var(--dash-text-muted)] opacity-25" />
            <p className="text-sm text-[var(--dash-text-muted)]">Select a conversation to start chatting</p>
          </div>
        )}
      </div>
    </div>
  );
}
