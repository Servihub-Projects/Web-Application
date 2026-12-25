'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Scale } from 'lucide-react';
import { toast } from 'sonner';
import { resolveDisputeAction } from '@/src/actions/booking';
import type { DisputeOutcome } from '@/src/lib/bookings';
import type { DisputedBooking } from '@/src/lib/types';
import { formatDate, formatPrice, timeAgo } from '@/src/lib/utils';
import EmptyState from '../shared/empty-state';
import ReasonModal from '../shared/reason-modal';

const OUTCOMES: Record<DisputeOutcome, { label: string; description: string }> = {
  RESUME: { label: 'Continue the work', description: 'The provider goes back to work and must mark it finished again.' },
  COMPLETE: { label: 'Complete the booking', description: 'The booking becomes complete. This cannot be undone.' },
  CANCEL: {
    label: 'Cancel the booking',
    description: 'The booking is cancelled and its job is closed. The client can reopen the job.',
  },
};

export default function DisputeList({ disputes }: { disputes: DisputedBooking[] }) {
  const [resolving, setResolving] = useState<{ booking: DisputedBooking; outcome: DisputeOutcome } | null>(null);
  const [isPending, startTransition] = useTransition();

  if (disputes.length === 0) {
    return <EmptyState icon={Scale} title="No open disputes" description="Problems reported by clients appear here." />;
  }

  const handleResolve = (note: string) => {
    if (!resolving) return;
    const { booking, outcome } = resolving;
    setResolving(null);
    startTransition(async () => {
      const result = await resolveDisputeAction({ bookingId: booking.id, outcome, note });
      if (result.success) toast.success('Dispute resolved. Both sides notified.');
      else toast.error(result.error);
    });
  };

  return (
    <div className="space-y-4">
      {disputes.map((booking) => (
        <article key={booking.id} className="card space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words font-semibold text-[var(--dash-text)]">
                {booking.jobRequestTitle ?? booking.service.title}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                {booking.disputedAt && `Reported ${formatDate(booking.disputedAt)} · `}
                Planned start {formatDate(booking.startDate)}
              </p>
            </div>
            <p className="font-bold text-[var(--dash-text)]">{formatPrice(booking.totalAmount)}</p>
          </div>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[var(--dash-text-muted)]">Client</dt>
              <dd className="break-words text-[var(--dash-text)]">{booking.client?.name}</dd>
              <dd className="break-words text-[var(--dash-text-muted)]">{booking.clientEmail}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--dash-text-muted)]">Provider</dt>
              <dd className="break-words text-[var(--dash-text)]">
                <Link href={`/providers/${booking.providerId}`} className="hover:text-orange-600">
                  {booking.provider?.name}
                </Link>
              </dd>
              <dd className="break-words text-[var(--dash-text-muted)]">{booking.providerEmail}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--dash-text-muted)]">Reported problem</dt>
              <dd className="whitespace-pre-line break-words text-[var(--dash-text)]">{booking.disputeReason}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--dash-text-muted)]">Work requested by the client</dt>
              <dd className="whitespace-pre-line break-words text-[var(--dash-text-muted)]">{booking.requestedWork}</dd>
            </div>
            {booking.proposalMessage && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-[var(--dash-text-muted)]">Provider&apos;s proposal</dt>
                <dd className="whitespace-pre-line break-words text-[var(--dash-text-muted)]">
                  {booking.proposalMessage}
                </dd>
              </div>
            )}
          </dl>

          <details className="text-sm">
            <summary className="cursor-pointer font-medium text-[var(--dash-text)]">
              Messages about this booking ({booking.messages.length})
            </summary>
            <ul className="app-scrollbar mt-3 max-h-80 space-y-3 overflow-y-auto">
              {booking.messages.map((message) => (
                <li key={message.id}>
                  <p suppressHydrationWarning className="text-xs text-[var(--dash-text-muted)]">
                    {message.senderId === booking.clientId ? booking.client?.name : booking.provider?.name} ·{' '}
                    {timeAgo(message.createdAt)}
                  </p>
                  <p className="whitespace-pre-line break-words text-[var(--dash-text)]">{message.content}</p>
                  {message.attachment && (
                    <a
                      href={message.attachment.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-words text-orange-600 hover:text-orange-700"
                    >
                      {message.attachment.name}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </details>

          <div className="flex flex-wrap gap-2 border-t border-[var(--dash-border)] pt-4">
            {(Object.keys(OUTCOMES) as DisputeOutcome[]).map((outcome) => (
              <button
                key={outcome}
                type="button"
                onClick={() => setResolving({ booking, outcome })}
                disabled={isPending}
                className="btn-secondary px-4 py-2 text-sm"
              >
                {OUTCOMES[outcome].label}
              </button>
            ))}
          </div>
        </article>
      ))}

      {resolving && (
        <ReasonModal
          title={OUTCOMES[resolving.outcome].label}
          description={OUTCOMES[resolving.outcome].description}
          label="Note (shared with both sides)"
          submitLabel={OUTCOMES[resolving.outcome].label}
          minLength={10}
          maxLength={1000}
          onSubmit={handleResolve}
          onClose={() => setResolving(null)}
        />
      )}
    </div>
  );
}
