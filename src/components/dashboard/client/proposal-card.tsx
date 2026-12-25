'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { BadgeCheck, CheckCircle, Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { acceptProposalAction, rejectProposalAction } from '@/src/actions/booking';
import { useCurrency } from '@/src/hooks/useCurrency';
import { bookingStatusColor, bookingStatusLabel, cn, formatDate, timeAgo } from '@/src/lib/utils';
import type { BookingActionResult, BookingWithDetails } from '@/src/lib/types';
import Avatar from '../shared/avatar';
import MessageLink from '../shared/message-link';

export default function ProposalCard({ proposal }: { proposal: BookingWithDetails }) {
  const format = useCurrency((s) => s.format);
  const [isPending, startTransition] = useTransition();
  const { provider } = proposal;
  if (!provider) return null;

  const isWaiting = proposal.status === 'PROPOSAL_SENT';

  const run = (action: (id: string) => Promise<BookingActionResult>, successMessage: string) => {
    startTransition(async () => {
      const result = await action(proposal.id);
      if (result.success) toast.success(successMessage);
      else toast.error(result.error);
    });
  };

  const handleAccept = () => {
    const question = `Accept ${provider.name}'s proposal for ${format(proposal.totalAmount)}? Any other proposals for this job will be declined.`;
    if (confirm(question)) run(acceptProposalAction, 'Proposal accepted. Provider notified.');
  };

  return (
    <article className={cn('card p-5', isWaiting && 'border-purple-200 dark:border-purple-900/60')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar
            name={provider.name}
            src={provider.avatar}
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-orange-100 text-sm font-bold text-orange-600 dark:bg-orange-950/40"
          />
          <div className="min-w-0">
            <p className="flex items-center gap-1 font-semibold text-[var(--dash-text)]">
              <Link href={`/providers/${provider.id}`} className="hover:text-orange-600">
                {provider.name}
              </Link>
              {provider.isVerified && <BadgeCheck size={15} className="text-blue-500" aria-label="Verified" />}
            </p>
            <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
              {provider.reviewCount && provider.rating
                ? `${provider.rating.toFixed(1)} ★ (${provider.reviewCount})`
                : 'No reviews yet'}
              {provider.yearsOfExperience !== null &&
                ` · ${provider.yearsOfExperience} year${provider.yearsOfExperience === 1 ? '' : 's'} of experience`}
            </p>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="font-bold text-[var(--dash-text)]">{format(proposal.totalAmount)}</p>
          <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
            Can start {formatDate(proposal.startDate)}
          </p>
        </div>
      </div>

      {proposal.proposalMessage && (
        <p className="mt-3 whitespace-pre-line break-words rounded-lg border border-[var(--dash-border)] bg-[var(--dash-bg)] px-3 py-2.5 text-sm leading-relaxed text-[var(--dash-text-muted)]">
          {proposal.proposalMessage}
        </p>
      )}
      {proposal.cancelledReason && (
        <p className="mt-3 break-words text-sm text-[var(--dash-text-muted)]">
          Cancellation reason: {proposal.cancelledReason}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {isWaiting ? (
          <>
            <button
              type="button"
              onClick={handleAccept}
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100 disabled:opacity-50 dark:bg-green-950/30 dark:hover:bg-green-950/50"
            >
              {isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
              Accept
            </button>
            <button
              type="button"
              onClick={() => run(rejectProposalAction, 'Proposal declined.')}
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:bg-red-950/30 dark:hover:bg-red-950/50"
            >
              <XCircle size={14} />
              Decline
            </button>
          </>
        ) : (
          <span
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs font-medium',
              bookingStatusColor(proposal.status)
            )}
          >
            {bookingStatusLabel(proposal.status)}
          </span>
        )}
        <Link
          href={`/providers/${provider.id}`}
          className="px-2 text-sm font-medium text-orange-500 hover:text-orange-600"
        >
          View profile
        </Link>
        <MessageLink userId={provider.id} bookingId={proposal.id} className="px-2 text-sm" />
        <span className="ml-auto text-xs text-[var(--dash-text-muted)]">Sent {timeAgo(proposal.createdAt)}</span>
      </div>
    </article>
  );
}
