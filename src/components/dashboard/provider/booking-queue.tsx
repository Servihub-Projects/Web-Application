'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle, Clock3, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  cn,
  formatDate,
  timeAgo,
  bookingStatusLabel,
  bookingStatusColor,
} from '@/src/lib/utils';
import { useCurrency } from '@/src/hooks/useCurrency';
import EmptyState from '../shared/empty-state';
import MessageLink from '../shared/message-link';
import ReasonModal from '../shared/reason-modal';
import {
  acceptBookingAction,
  cancelBookingAction,
  declineBookingAction,
  requestCompletionAction,
  startWorkAction,
} from '@/src/actions/booking';
import Avatar from '../shared/avatar';
import type { BookingActionResult, BookingStatus, BookingWithDetails } from '@/src/lib/types';

interface BookingQueueProps {
  bookings: BookingWithDetails[];
}

const STATUS_FILTERS: { label: string; value: BookingStatus | 'ALL' }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'Proposals', value: 'PROPOSAL_SENT' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Accepted', value: 'ACCEPTED' },
  { label: 'In Progress', value: 'IN_PROGRESS' },
  { label: 'Awaiting Confirmation', value: 'COMPLETED_PENDING_CONFIRMATION' },
  { label: 'Disputed', value: 'DISPUTED' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Declined', value: 'DECLINED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

const WORK_STEPS: Partial<
  Record<
    BookingStatus,
    { label: string; success: string; action: (id: string) => Promise<BookingActionResult> }
  >
> = {
  ACCEPTED: { label: 'Start work', success: 'Work started. Client notified.', action: startWorkAction },
  IN_PROGRESS: {
    label: 'Mark as finished',
    success: 'Client asked to confirm.',
    action: requestCompletionAction,
  },
  DISPUTED: { label: 'Agree to fix it', success: 'Work restarted. Client notified.', action: startWorkAction },
};

export default function BookingQueue({ bookings }: BookingQueueProps) {
  const [filter, setFilter] = useState<BookingStatus | 'ALL'>('ALL');
  const [cancelling, setCancelling] = useState<BookingWithDetails | null>(null);
  const [isPending, startTransition] = useTransition();
  const format = useCurrency((s) => s.format);

  const filtered =
    filter === 'ALL' ? bookings : bookings.filter((b) => b.status === filter);

  const run = (
    id: string,
    action: (id: string) => Promise<BookingActionResult>,
    successMessage: string
  ) => {
    startTransition(async () => {
      const result = await action(id);
      if (result.success) toast.success(successMessage);
      else toast.error(result.error);
    });
  };

  const handleCancel = (reason: string) => {
    if (!cancelling) return;
    run(cancelling.id, (id) => cancelBookingAction(id, { reason }), 'Booking cancelled. Client notified.');
    setCancelling(null);
  };

  return (
    <div className="space-y-4">
      {/* Filter tabs */}
      <div className="flex gap-1 bg-[var(--dash-bg)] rounded-lg p-1 w-fit flex-wrap">
        {STATUS_FILTERS.map(({ label, value }) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className={cn(
              'px-3 py-1.5 rounded-md text-xs font-medium transition-all',
              filter === value
                ? 'bg-white dark:bg-[var(--dash-card)] text-[var(--dash-text)] shadow-sm'
                : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
            )}
          >
            {label}
            <span className="ml-1.5 text-[10px] opacity-60">
              {value === 'ALL'
                ? bookings.length
                : bookings.filter((b) => b.status === value).length}
            </span>
          </button>
        ))}
      </div>

      {/* Queue */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No bookings here"
          description="Bookings in this status will appear here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((booking) => (
            <div key={booking.id} className="card p-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  {booking.client && (
                    <Avatar
                      name={booking.client.name}
                      src={booking.client.avatar}
                      className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950/40 flex items-center justify-center text-sm font-bold text-blue-600 flex-shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--dash-text)] truncate">
                      {booking.jobRequestId ? (
                        <Link
                          href={`/dashboard/find-clients/${booking.jobRequestId}`}
                          className="hover:text-orange-600"
                        >
                          {booking.jobRequestTitle}
                        </Link>
                      ) : (
                        booking.service.title
                      )}
                    </p>
                    <p className="text-sm text-[var(--dash-text-muted)] mt-0.5">
                      {booking.client?.name} · {timeAgo(booking.createdAt)} ·{' '}
                      <MessageLink userId={booking.clientId} bookingId={booking.id} />
                    </p>
                    {booking.proposalMessage && (
                      <p className="mt-2 text-xs font-medium text-[var(--dash-text-muted)]">Your proposal</p>
                    )}
                    <p className="mt-1 whitespace-pre-line break-words text-sm text-[var(--dash-text-muted)]">
                      {booking.proposalMessage ?? booking.description}
                    </p>
                    {booking.cancelledReason && (
                      <p className="mt-2 break-words text-sm text-[var(--dash-text-muted)]">
                        Cancellation reason: {booking.cancelledReason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  <span
                    className={cn(
                      'text-xs font-medium px-2.5 py-1 rounded-full border',
                      bookingStatusColor(booking.status)
                    )}
                  >
                    {bookingStatusLabel(booking.status)}
                  </span>
                  <span className="text-base font-bold text-[var(--dash-text)]">
                    {format(booking.totalAmount)}
                  </span>
                  <span className="text-xs text-[var(--dash-text-muted)]">
                    Starts {formatDate(booking.startDate)}
                  </span>
                </div>
              </div>

              {/* Actions */}
              {booking.status === 'PENDING' && (
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => run(booking.id, acceptBookingAction, 'Booking accepted. Client notified.')}
                    disabled={isPending}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-green-50 text-green-700 hover:bg-green-100 dark:bg-green-950/30 dark:hover:bg-green-950/50 transition-colors disabled:opacity-50"
                  >
                    <CheckCircle size={14} />
                    Accept
                  </button>
                  <button
                    onClick={() => run(booking.id, declineBookingAction, 'Booking declined.')}
                    disabled={isPending}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-950/50 transition-colors disabled:opacity-50"
                  >
                    <XCircle size={14} />
                    Decline
                  </button>
                </div>
              )}

              {booking.status === 'DISPUTED' && (
                <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30">
                  <p className="font-medium">The client reported a problem</p>
                  <p className="mt-1 whitespace-pre-line break-words">{booking.disputeReason}</p>
                </div>
              )}

              {booking.status in WORK_STEPS && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      const step = WORK_STEPS[booking.status]!;
                      run(booking.id, step.action, step.success);
                    }}
                    disabled={isPending}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-green-50 text-green-700 hover:bg-green-100 dark:bg-green-950/30 dark:hover:bg-green-950/50 transition-colors disabled:opacity-50"
                  >
                    <CheckCircle size={14} />
                    {WORK_STEPS[booking.status]!.label}
                  </button>
                  <button
                    onClick={() => setCancelling(booking)}
                    disabled={isPending}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-950/50 transition-colors disabled:opacity-50"
                  >
                    <XCircle size={14} />
                    Cancel booking
                  </button>
                </div>
              )}

              {booking.autoCompletesAt && (
                <p className="mt-4 flex items-center gap-1.5 border-t border-[var(--dash-border)] pt-3 text-xs text-[var(--dash-text-muted)]">
                  <Clock3 size={13} className="flex-shrink-0" />
                  Waiting for the client to confirm. Without an answer, it completes automatically on or after{' '}
                  {formatDate(booking.autoCompletesAt)}.
                </p>
              )}

              {/* Proposals you sent to clients — awaiting their decision. */}
              {booking.status === 'PROPOSAL_SENT' && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dash-border)] pt-3">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--dash-text-muted)]">
                    <Clock3 size={13} />
                    Awaiting client response
                  </span>
                  <button
                    onClick={() => run(booking.id, cancelBookingAction, 'Proposal withdrawn.')}
                    disabled={isPending}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-950/50 transition-colors disabled:opacity-50"
                  >
                    <XCircle size={14} />
                    Withdraw
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {cancelling && (
        <ReasonModal
          title="Cancel this booking?"
          description={cancelling.description}
          label="Reason (shared with the client)"
          submitLabel="Cancel booking"
          maxLength={500}
          onSubmit={handleCancel}
          onClose={() => setCancelling(null)}
        />
      )}
    </div>
  );
}
