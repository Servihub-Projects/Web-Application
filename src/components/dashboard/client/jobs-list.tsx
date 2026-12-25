'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BriefcaseBusiness, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { JobBadges, JobFacts } from '../shared/job-summary';
import EmptyState from '../shared/empty-state';
import JobActions from './job-actions';
import PostJobModal from './post-job-modal';
import type { ClientJob } from '@/src/lib/types';

const STATUS_TABS = [
  { key: 'ALL',       label: 'All' },
  { key: 'OPEN',      label: 'Open' },
  { key: 'ASSIGNED',  label: 'Assigned' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CLOSED',    label: 'Closed' },
] as const;

type TabKey = (typeof STATUS_TABS)[number]['key'];

function JobCard({ job }: { job: ClientJob }) {
  const href = `/dashboard/jobs/${job.id}`;

  return (
    <div className="card space-y-3 p-4">
      <JobBadges job={job} showStatus />
      <h3 className="break-words text-sm font-semibold text-[var(--dash-text)]">
        <Link href={href} className="hover:text-orange-600">{job.title}</Link>
      </h3>
      <p className="line-clamp-2 break-words text-sm text-[var(--dash-text-muted)]">{job.description}</p>
      <JobFacts job={job} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dash-border)] pt-2">
        <JobActions job={job} />
        <Link href={href} className="px-2.5 py-1.5 text-xs font-medium text-orange-500 hover:text-orange-600">
          {job.openProposalCount > 0
            ? `Review ${job.openProposalCount} proposal${job.openProposalCount === 1 ? '' : 's'}`
            : 'View job'}
        </Link>
      </div>
    </div>
  );
}

interface JobsListProps {
  jobs: ClientJob[];
}

export default function JobsList({ jobs }: JobsListProps) {
  const [tab, setTab] = useState<TabKey>('ALL');
  const [postOpen, setPostOpen] = useState(false);

  const filtered = jobs.filter((j) => tab === 'ALL' || j.status === tab);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Tabs */}
        <div className="flex flex-wrap gap-1 bg-[var(--dash-bg)] rounded-lg p-1">
          {STATUS_TABS.map(({ key, label }) => {
            const count = key === 'ALL' ? jobs.length : jobs.filter((j) => j.status === key).length;
            return (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  tab === key
                    ? 'bg-[var(--dash-card)] text-[var(--dash-text)] shadow-sm'
                    : 'text-[var(--dash-text-muted)] hover:text-[var(--dash-text)]'
                }`}
              >
                {label}
                {count > 0 && (
                  <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${
                    tab === key ? 'bg-orange-100 text-orange-600' : 'bg-[var(--dash-border)] text-[var(--dash-text-muted)]'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setPostOpen(true)}
          className="btn-primary flex items-center gap-2 py-2"
        >
          <Plus size={15} /> Post a job
        </button>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title={tab === 'ALL' ? 'No jobs posted yet' : `No ${tab.toLowerCase()} jobs`}
          description={
            tab === 'ALL'
              ? 'Post your first job listing to find skilled providers in your area.'
              : `You have no ${tab.toLowerCase()} job listings.`
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((job) => <JobCard key={job.id} job={job} />)}
        </div>
      )}

      {postOpen && (
        <PostJobModal
          onClose={() => setPostOpen(false)}
          onSuccess={() => {
            setPostOpen(false);
            toast.success('Job posted.');
          }}
        />
      )}
    </div>
  );
}
