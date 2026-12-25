'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { AlertTriangle, Briefcase, ClipboardCheck, Inbox, Loader2, Star, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  cn,
  formatDate,
  bookingStatusLabel,
  bookingStatusColor,
} from '@/src/lib/utils';
import { useCurrency } from '@/src/hooks/useCurrency';
import EmptyState from '../shared/empty-state';
import Modal from '../shared/modal';
import {
  cancelBookingAction,
  confirmCompletionAction,
  createReviewAction,
  reportProblemAction,
} from '@/src/actions/booking';
import type { JobOutcome } from '@/src/lib/bookings';
import Avatar from '../shared/avatar';
import StarRating from '../../shared/star-rating';
import MessageLink from '../shared/message-link';
import ReasonModal from '../shared/reason-modal';
import ConfirmationCard from './confirmation-card';
import ProposalCard from './proposal-card';
import ReviewModal from './review-modal';
import type { BookingActionResult, BookingWithDetails } from '@/src/lib/types';

interface MyHiresProps {
  bookings: BookingWithDetails[];
}

export default function MyHires({ bookings }: MyHiresProps) {
  const format = useCurrency((s) => s.format);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<BookingWithDetails | null>(null);
  const [reporting, setReporting] = useState<BookingWithDetails | null>(null);
  const [reviewing, setReviewing] = useState<BookingWithDetails | null>(null);
  const [, startTransition] = useTransition();

  const proposals = useMemo(
    () => bookings.filter((b) => b.status === 'PROPOSAL_SENT'),
    [bookings]
  );
  const proposalGroups = useMemo(() => {
    const groups = new Map<string, { key: string; title: string; items: BookingWithDetails[] }>();
    for (const proposal of proposals) {
      const key = proposal.jobRequestId ?? proposal.id;
      const group = groups.get(key) ?? { key, title: proposal.jobRequestTitle ?? proposal.description, items: [] };
      group.items.push(proposal);
      groups.set(key, group);
    }
    return [...groups.values()];
  }, [proposals]);
  const toConfirm = useMemo(
    () => bookings.filter((b) => b.status === 'COMPLETED_PENDING_CONFIRMATION' || b.status === 'DISPUTED'),
    [bookings]
  );
  const others = useMemo(
    () => bookings.filter((b) => !proposals.includes(b) && !toConfirm.includes(b)),
    [bookings, proposals, toConfirm]
  );

  const run = (
    id: string,
    action: (id: string) => Promise<BookingActionResult>,
    successMessage: string,
    onSuccess?: () => void
  ) => {
    setPendingId(id);
    startTransition(async () => {
      const result = await action(id);
      if (result.success) {
        toast.success(successMessage);
        onSuccess?.();
      } else {
        toast.error(result.error);
      }
      setPendingId(null);
    });
  };

  const handleCancel = (booking: BookingWithDetails) => {
    if (booking.status === 'ACCEPTED' && booking.jobRequestId) setCancelling(booking);
    else run(booking.id, cancelBookingAction, 'Booking cancelled.');
  };

  const cancelWithOutcome = (jobOutcome: JobOutcome) => {
    if (!cancelling) return;
    run(
      cancelling.id,
      (id) => cancelBookingAction(id, { jobOutcome }),
      jobOutcome === 'REOPEN' ? 'Booking cancelled and job reopened.' : 'Booking cancelled and job closed.'
    );
    setCancelling(null);
  };

  const handleConfirm = (booking: BookingWithDetails) => {
    if (confirm('Confirm this work is complete? This is final and cannot be undone.')) {
      run(booking.id, confirmCompletionAction, 'Work confirmed as complete.', () => setReviewing(booking));
    }
  };

  const handleReview = (rating: number, comment: string) => {
    if (!reviewing) return;
    run(
      reviewing.id,
      (bookingId) => createReviewAction({ bookingId, rating, comment }),
      'Thank you. Your review is now public.',
      () => setReviewing(null)
    );
  };

  const handleReport = (reason: string) => {
    if (!reporting) return;
    run(reporting.id, (id) => reportProblemAction(id, reason), 'Problem reported. Provider notified.');
    setReporting(null);
  };

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={Briefcase}
        title="No hires yet"
        description="Start by discovering talented providers for your next project."
        action={{ label: 'Discover providers', href: '/dashboard/discover' }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {toConfirm.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--dash-text)]">
            <ClipboardCheck size={16} className="text-teal-600" /> Needs your attention
          </h2>
          {toConfirm.map((booking) => (
            <ConfirmationCard
              key={booking.id}
              booking={booking}
              isPending={pendingId === booking.id}
              onConfirm={() => handleConfirm(booking)}
              onReport={() => setReporting(booking)}
            />
          ))}
        </section>
      )}

      {/* Incoming proposals — providers responding to your job requests */}
      {proposals.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center gap-2">
            <Inbox size={16} className="text-purple-500" />
            <h2 className="text-sm font-semibold text-[var(--dash-text)]">
              Proposals for review
              <span className="ml-1.5 text-xs font-normal text-[var(--dash-text-muted)]">
                ({proposals.length})
              </span>
            </h2>
          </div>

          {proposalGroups.map(({ key, title, items }) => (
            <div key={key} className="space-y-3">
              <h3 className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-[var(--dash-text)]">
                {items[0].jobRequestId ? (
                  <Link href={`/dashboard/jobs/${items[0].jobRequestId}`} className="hover:text-orange-600">
                    {title}
                  </Link>
                ) : (
                  title
                )}
                <span className="text-xs font-normal text-[var(--dash-text-muted)]">
                  {items.length} proposal{items.length === 1 ? '' : 's'}
                </span>
              </h3>
              {items.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} />)}
            </div>
          ))}
        </section>
      )}

      {/* All bookings */}
      {others.length > 0 && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--dash-border)] bg-[var(--dash-bg)]">
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--dash-text-muted)]">
                    Service
                  </th>
                  <th className="hidden px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--dash-text-muted)] md:table-cell">
                    Provider
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--dash-text-muted)]">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-[var(--dash-text-muted)]">
                    Amount
                  </th>
                  <th className="hidden px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-[var(--dash-text-muted)] md:table-cell">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dash-border)]">
                {others.map((booking) => {
                  const isRowPending = pendingId === booking.id;
                  const canCancel = booking.status === 'PENDING' || booking.status === 'ACCEPTED';
                  const canReport = booking.status === 'IN_PROGRESS';
                  const actions = (canCancel || canReport || booking.status === 'COMPLETED') && (
                    <>
                      {booking.status !== 'COMPLETED' && (
                        <MessageLink
                          userId={booking.providerId}
                          bookingId={booking.id}
                          className="px-2.5 py-1.5 text-xs"
                        />
                      )}
                      {canReport && (
                        <button
                          onClick={() => setReporting(booking)}
                          disabled={isRowPending}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/30"
                        >
                          <AlertTriangle size={13} />
                          Report a problem
                        </button>
                      )}
                      {canCancel && (
                        <button
                          onClick={() => handleCancel(booking)}
                          disabled={isRowPending}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/30"
                        >
                          {isRowPending ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />}
                          Cancel
                        </button>
                      )}
                      {booking.status === 'COMPLETED' &&
                        (booking.reviewRating ? (
                          <StarRating rating={booking.reviewRating} />
                        ) : (
                          <button
                            onClick={() => setReviewing(booking)}
                            disabled={isRowPending}
                            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-50 disabled:opacity-50 dark:hover:bg-amber-950/30"
                          >
                            {isRowPending ? <Loader2 size={13} className="animate-spin" /> : <Star size={13} />}
                            Leave a review
                          </button>
                        ))}
                    </>
                  );

                  return (
                    <tr key={booking.id} className="transition-colors hover:bg-[var(--dash-bg)]">
                      <td className="px-4 py-3.5">
                        <p className="line-clamp-1 font-medium text-[var(--dash-text)]">
                          {booking.jobRequestId ? (
                            <Link href={`/dashboard/jobs/${booking.jobRequestId}`} className="hover:text-orange-600">
                              {booking.jobRequestTitle}
                            </Link>
                          ) : (
                            booking.service.title
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--dash-text-muted)]">
                          {booking.service.category} · Starts {formatDate(booking.startDate)}
                        </p>
                        {booking.cancelledReason && (
                          <p className="mt-0.5 max-w-xs break-words text-xs text-[var(--dash-text-muted)]">
                            Reason: {booking.cancelledReason}
                          </p>
                        )}
                        {actions && <div className="mt-2 flex flex-wrap gap-2 md:hidden">{actions}</div>}
                      </td>

                      <td className="hidden px-4 py-3.5 md:table-cell">
                        {booking.provider && (
                          <div className="flex items-center gap-2">
                            <Avatar
                              name={booking.provider.name}
                              src={booking.provider.avatar}
                              className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-600 dark:bg-orange-950/40"
                            />
                            <Link
                              href={`/providers/${booking.provider.id}`}
                              className="text-[var(--dash-text)] hover:text-orange-600"
                            >
                              {booking.provider.name}
                            </Link>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            'inline-flex rounded-full border px-2.5 py-1 text-xs font-medium',
                            bookingStatusColor(booking.status)
                          )}
                        >
                          {bookingStatusLabel(booking.status)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right font-semibold text-[var(--dash-text)]">
                        {format(booking.totalAmount)}
                      </td>

                      <td className="hidden px-4 py-3.5 md:table-cell">
                        <div className="flex justify-end gap-2 whitespace-nowrap">
                          {actions || <span className="text-xs text-[var(--dash-text-muted)]">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reviewing && (
        <ReviewModal
          booking={reviewing}
          isPending={pendingId === reviewing.id}
          onSubmit={handleReview}
          onClose={() => setReviewing(null)}
        />
      )}

      {reporting && (
        <ReasonModal
          title="Report a problem"
          description={reporting.jobRequestTitle ?? reporting.service.title}
          label="What went wrong? (shared with the provider and ServiHub)"
          submitLabel="Report problem"
          minLength={10}
          maxLength={1000}
          onSubmit={handleReport}
          onClose={() => setReporting(null)}
        />
      )}

      {cancelling && (
        <Modal
          title="Cancel this booking?"
          description={cancelling.jobRequestTitle}
          onClose={() => setCancelling(null)}
        >
          <p className="text-sm text-[var(--dash-text-muted)]">
            Choose what happens to your job. Reopening it lets providers send new proposals.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => cancelWithOutcome('REOPEN')}
              className="btn-primary min-h-10 px-4 text-sm"
            >
              Cancel booking and reopen job
            </button>
            <button
              type="button"
              onClick={() => cancelWithOutcome('CLOSE')}
              className="btn-secondary min-h-10 px-4 text-sm"
            >
              Cancel booking and close job
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
