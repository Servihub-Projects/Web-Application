'use client';

import Link from 'next/link';
import { AlertTriangle, CheckCircle } from 'lucide-react';
import { useCurrency } from '@/src/hooks/useCurrency';
import { bookingStatusColor, bookingStatusLabel, cn, formatDate } from '@/src/lib/utils';
import MessageLink from '../shared/message-link';
import type { BookingWithDetails } from '@/src/lib/types';

interface ConfirmationCardProps {
  booking: BookingWithDetails;
  isPending: boolean;
  onConfirm: () => void;
  onReport: () => void;
}

export default function ConfirmationCard({ booking, isPending, onConfirm, onReport }: ConfirmationCardProps) {
  const format = useCurrency((s) => s.format);
  const isDisputed = booking.status === 'DISPUTED';

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words font-semibold text-[var(--dash-text)]">
            {booking.jobRequestId ? (
              <Link href={`/dashboard/jobs/${booking.jobRequestId}`} className="hover:text-orange-600">
                {booking.jobRequestTitle}
              </Link>
            ) : (
              booking.service.title
            )}
          </p>
          {booking.provider && (
            <p className="mt-0.5 text-sm text-[var(--dash-text-muted)]">
              <Link href={`/providers/${booking.provider.id}`} className="hover:text-orange-600">
                {booking.provider.name}
              </Link>{' '}
              · {format(booking.totalAmount)}
            </p>
          )}
        </div>
        <span className={cn('rounded-full border px-2.5 py-1 text-xs font-medium', bookingStatusColor(booking.status))}>
          {bookingStatusLabel(booking.status)}
        </span>
      </div>

      {isDisputed ? (
        <div className="mt-3 text-sm text-[var(--dash-text-muted)]">
          <p className="whitespace-pre-line break-words">You reported: {booking.disputeReason}</p>
          <p className="mt-2">
            The provider can agree to fix it, and ServiHub can step in. If it has been put right, you can confirm the
            work is complete.
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-[var(--dash-text-muted)]">
          The provider says this work is finished. Check it, then confirm or report a problem.
          {booking.autoCompletesAt &&
            ` Without an answer, it completes automatically on or after ${formatDate(booking.autoCompletesAt)}.`}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={isPending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100 disabled:opacity-50 dark:bg-green-950/30 dark:hover:bg-green-950/50"
        >
          <CheckCircle size={14} /> Confirm complete
        </button>
        {!isDisputed && (
          <button
            type="button"
            onClick={onReport}
            disabled={isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:bg-red-950/30 dark:hover:bg-red-950/50"
          >
            <AlertTriangle size={14} /> Report a problem
          </button>
        )}
        <MessageLink userId={booking.providerId} bookingId={booking.id} className="px-2 text-sm" />
      </div>
    </article>
  );
}
