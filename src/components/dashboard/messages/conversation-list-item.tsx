'use client';

import Link from 'next/link';
import { cn, timeAgo } from '@/src/lib/utils';
import Avatar from '../shared/avatar';
import type { ConversationSummary } from '@/src/lib/types';

interface ConversationListItemProps {
  conversation: ConversationSummary;
  isActive: boolean;
}

export function ConversationListItem({
  conversation: conv,
  isActive,
}: ConversationListItemProps) {
  const unread = conv.unreadCount;

  return (
    <Link
      href={`/dashboard/messages?with=${conv.otherUser.id}`}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'flex w-full items-start gap-3 px-3 py-3.5 text-left transition-colors sm:px-4 sm:py-4',
        'min-h-[72px] active:bg-[var(--dash-bg)]',
        isActive ? 'md:bg-orange-50 md:dark:bg-orange-950/20' : 'hover:bg-[var(--dash-bg)]'
      )}
    >
      <Avatar
        name={conv.otherUser.name}
        src={conv.otherUser.avatar}
        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-100 to-orange-200 text-xs font-bold text-orange-600 dark:from-orange-950/50 dark:to-orange-900/50"
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-semibold text-[var(--dash-text)]">{conv.otherUser.name}</p>
          <div className="flex flex-shrink-0 items-center gap-1.5">
            <p suppressHydrationWarning className="whitespace-nowrap text-[10px] text-[var(--dash-text-muted)] opacity-80">
              {timeAgo(conv.lastMessageAt)}
            </p>
            {unread > 0 && (
              <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </div>
        </div>
        <p className={cn(
            'mt-1 line-clamp-2 break-words text-xs leading-relaxed',
            unread > 0 ? 'font-medium text-[var(--dash-text)]' : 'text-[var(--dash-text-muted)]'
          )}>
          {conv.lastMessage}
        </p>
      </div>
    </Link>
  );
}
