'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { cn, roleLabel } from '@/src/lib/utils';
import Avatar from '../shared/avatar';
import type { ChatPartner } from '@/src/lib/types';

interface ChatHeaderProps {
  partner: ChatPartner;
}

export function ChatHeader({ partner }: ChatHeaderProps) {
  return (
    <div className="flex min-h-[52px] items-center gap-2 border-b border-[var(--dash-border)] px-2 py-2 sm:min-h-14 sm:gap-3 sm:px-4 sm:py-3">
      <Link
        href="/dashboard/messages"
        className={cn(
          'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl',
          'text-[var(--dash-text)] transition-colors md:hidden',
          'hover:bg-[var(--dash-bg)] active:scale-95'
        )}
        aria-label="Back to conversations"
      >
        <ChevronLeft size={22} strokeWidth={2.25} />
      </Link>

      <Avatar
        name={partner.name}
        src={partner.avatar}
        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-100 to-orange-200 text-xs font-bold text-orange-600 dark:from-orange-950/50 dark:to-orange-900/50"
      />

      <div className="min-w-0 flex-1 py-0.5">
        <p className="truncate text-sm font-semibold text-[var(--dash-text)] sm:text-base">
          {partner.role === 'PROVIDER' ? (
            <Link href={`/providers/${partner.id}`} className="hover:text-orange-600">
              {partner.name}
            </Link>
          ) : (
            partner.name
          )}
        </p>
        <p className="truncate text-xs leading-tight text-[var(--dash-text-muted)]">
          {roleLabel(partner.role)}
        </p>
      </div>
    </div>
  );
}
