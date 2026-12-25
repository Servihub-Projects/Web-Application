'use client';

import { cn } from '@/src/lib/utils';
import { useInbox } from '../inbox-provider';

/** Unread message count, shown only beside the Messages link. */
export default function UnreadBadge({ href, className }: { href: string; className?: string }) {
  const { unreadMessages } = useInbox().inbox;
  if (href !== '/dashboard/messages' || unreadMessages === 0) return null;

  return (
    <span
      className={cn(
        'flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold leading-none text-white',
        className
      )}
    >
      {unreadMessages > 99 ? '99+' : unreadMessages}
      <span className="sr-only"> unread</span>
    </span>
  );
}
