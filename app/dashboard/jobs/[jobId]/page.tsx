import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getClientJob } from '@/src/lib/data';
import JobActions from '@/src/components/dashboard/client/job-actions';
import JobProposals from '@/src/components/dashboard/client/job-proposals';
import { JobBadges, JobFacts } from '@/src/components/dashboard/shared/job-summary';

export default async function ClientJobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'CLIENT') redirect('/dashboard');

  const result = await getClientJob(user.id, (await params).jobId);
  if (!result) notFound();
  const { job, proposals } = result;

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        href="/dashboard/jobs"
        className="inline-flex items-center gap-1 text-sm font-medium text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]"
      >
        <ChevronLeft size={16} /> My Jobs
      </Link>

      <div className="card space-y-4 p-5 sm:p-6">
        <JobBadges job={job} showStatus />
        <h1 className="break-words text-xl font-bold text-[var(--dash-text)]">{job.title}</h1>
        <JobFacts job={job} />
        <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[var(--dash-text-muted)]">
          {job.description}
        </p>
        {job.status !== 'ASSIGNED' ? (
          <div className="border-t border-[var(--dash-border)] pt-3">
            <JobActions job={job} />
          </div>
        ) : (
          <Link
            href="/dashboard/my-hires"
            className="inline-block text-sm font-medium text-orange-500 hover:text-orange-600"
          >
            Manage this booking in My Hires
          </Link>
        )}
      </div>

      <JobProposals proposals={proposals} />
    </div>
  );
}
