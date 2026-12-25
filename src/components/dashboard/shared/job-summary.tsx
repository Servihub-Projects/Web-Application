'use client';

import { Clock, MapPin, Wallet } from 'lucide-react';
import { useCurrency } from '@/src/hooks/useCurrency';
import { cn, timeAgo } from '@/src/lib/utils';
import type { JobRequest, JobUrgency } from '@/src/lib/types';

const URGENCY: Record<JobUrgency, { label: string; color: string }> = {
  FLEXIBLE: { label: 'Flexible', color: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' },
  WITHIN_WEEK: { label: 'Within a week', color: 'bg-blue-50 text-blue-600 dark:bg-blue-950/30' },
  URGENT: { label: 'Urgent', color: 'bg-red-50 text-red-600 dark:bg-red-950/30' },
};

const STATUS: Record<JobRequest['status'], { label: string; color: string }> = {
  OPEN: { label: 'Open', color: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/30' },
  ASSIGNED: { label: 'Assigned', color: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30' },
  COMPLETED: { label: 'Completed', color: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30' },
  CLOSED: { label: 'Closed', color: 'bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-800' },
};

export function JobBadges({ job, showStatus = false }: { job: JobRequest; showStatus?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
      {showStatus && (
        <span className={cn('rounded-full border px-2 py-0.5', STATUS[job.status].color)}>
          {STATUS[job.status].label}
        </span>
      )}
      <span className="rounded-full bg-orange-50 px-2 py-0.5 text-orange-600 dark:bg-orange-950/30">
        {job.category}
      </span>
      <span className={cn('rounded-full px-2 py-0.5', URGENCY[job.urgency].color)}>
        {URGENCY[job.urgency].label}
      </span>
    </div>
  );
}

export function budgetText({ budgetMin, budgetMax }: JobRequest, format: (amount: number) => string): string {
  if (budgetMin > 0 && budgetMax > 0) return `Budget: ${format(budgetMin)} – ${format(budgetMax)}`;
  if (budgetMin > 0) return `Budget: from ${format(budgetMin)}`;
  if (budgetMax > 0) return `Budget: up to ${format(budgetMax)}`;
  return 'Budget: not set';
}

export function JobFacts({ job, children }: { job: JobRequest; children?: React.ReactNode }) {
  const format = useCurrency((s) => s.format);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--dash-text-muted)]">
      <span className="flex items-center gap-1 font-medium text-[var(--dash-text)]">
        <Wallet size={12} /> {budgetText(job, format)}
      </span>
      <span className="flex items-center gap-1">
        <MapPin size={12} /> {job.location}
      </span>
      <span className="flex items-center gap-1">
        <Clock size={12} /> {timeAgo(job.createdAt)}
      </span>
      {children}
    </div>
  );
}
