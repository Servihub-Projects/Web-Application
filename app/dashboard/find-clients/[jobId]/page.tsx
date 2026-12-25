import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getJobForProvider } from '@/src/lib/data';
import { formatDate, formatPrice, bookingStatusColor, bookingStatusLabel, cn } from '@/src/lib/utils';
import SendProposalButton from '@/src/components/dashboard/provider/send-proposal-button';
import Avatar from '@/src/components/dashboard/shared/avatar';
import { JobBadges, JobFacts } from '@/src/components/dashboard/shared/job-summary';

export default async function ProviderJobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'PROVIDER') redirect('/dashboard');

  const result = await getJobForProvider(user.id, (await params).jobId);
  if (!result) notFound();
  const { job, proposals } = result;

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        href="/dashboard/find-clients"
        className="inline-flex items-center gap-1 text-sm font-medium text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
      >
        <ChevronLeft size={16} /> Find Clients
      </Link>

      <div className="card space-y-4 p-5 sm:p-6">
        <JobBadges job={job} showStatus />
        <h1 className="break-words text-xl font-bold text-[var(--dash-text)]">{job.title}</h1>
        <JobFacts job={job} />
        <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[var(--dash-text-muted)]">
          {job.description}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--dash-border)] pt-4">
          <div className="flex items-center gap-3">
            <Avatar
              name={job.client.name}
              src={job.client.avatar}
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-600 dark:bg-blue-950/40"
            />
            <div>
              <p className="text-sm font-semibold text-[var(--dash-text)]">{job.client.name}</p>
              {job.client.location && (
                <p className="text-xs text-[var(--dash-text-muted)]">{job.client.location}</p>
              )}
            </div>
          </div>
          <SendProposalButton job={job} />
        </div>
      </div>

      {proposals.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--dash-text)]">Your proposals</h2>
            <Link href="/dashboard/bookings" className="text-xs font-medium text-orange-500 hover:text-orange-600">
              Manage in Bookings
            </Link>
          </div>
          {proposals.map((proposal) => (
            <article key={proposal.id} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-bold text-[var(--dash-text)]">
                  {formatPrice(proposal.totalAmount, user.preferredCurrency)}
                </p>
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs font-medium',
                    bookingStatusColor(proposal.status)
                  )}
                >
                  {bookingStatusLabel(proposal.status)}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--dash-text-muted)]">
                Sent {formatDate(proposal.createdAt)} · Start {formatDate(proposal.startDate)}
              </p>
              <p className="mt-3 whitespace-pre-line break-words text-sm text-[var(--dash-text-muted)]">
                {proposal.proposalMessage}
              </p>
            </article>
          ))}
          {job.status === 'OPEN' && !job.hasOpenProposal && job.proposalsLeft > 0 && (
            <p className="text-xs text-[var(--dash-text-muted)]">
              You can send {job.proposalsLeft} more proposal{job.proposalsLeft === 1 ? '' : 's'} for this job.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
