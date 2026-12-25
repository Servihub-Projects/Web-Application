// src/components/dashboard/client-directory.tsx
'use client';

import Link from 'next/link';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useTransition } from 'react';
import { Search, SlidersHorizontal, X, Users } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { NIGERIAN_STATES } from '@/src/lib/constants/currencies';
import EmptyState from '../shared/empty-state';
import { JobBadges, JobFacts } from '../shared/job-summary';
import SendProposalButton from './send-proposal-button';
import Avatar from '../shared/avatar';
import type { JobRequestWithClient, ServiceCategory, PaginatedResult } from '@/src/lib/types';

interface ClientDirectoryProps {
  initialData: PaginatedResult<JobRequestWithClient>;
}

const CATEGORIES: ServiceCategory[] = [
  'Electrical', 'Plumbing', 'Carpentry', 'Painting', 'Masonry',
  'Interior Design', 'Landscaping', 'Cleaning', 'Security', 'HVAC', 'Roofing', 'Tiling',
];

// Builds a window like: [1, 2, '...', 7, 8, 9, '...', 15]
function getPageWindow(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | '...')[] = [1];
  if (current > 3) pages.push('...');
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) {
    pages.push(i);
  }
  if (current < total - 2) pages.push('...');
  pages.push(total);
  return pages;
}

export default function ClientDirectory({ initialData }: ClientDirectoryProps) {
  const { items, total, page, totalPages } = initialData;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Generic helper — updates one or more URL params and navigates
  const updateParams = useCallback(
    (updates: Record<string, string>, resetPage = true) => {
      const next = new URLSearchParams(params.toString());
      Object.entries(updates).forEach(([k, v]) => {
        if (v) next.set(k, v);
        else next.delete(k);
      });
      if (resetPage) next.delete('page'); // always go back to page 1 when filters change
      startTransition(() => router.push(`${pathname}?${next.toString()}`));
    },
    [params, pathname, router]
  );

  const goToPage = (p: number) => updateParams({ page: String(p) }, false);

  const clearFilters = () => {
    startTransition(() => router.push(pathname));
  };

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const hasFilters = params.get('search') || params.get('category') ||
    params.get('location') || params.get('urgency');

  return (
    // Dim the list while a navigation is in flight
    <div className={cn('space-y-5 transition-opacity duration-150', isPending && 'opacity-50 pointer-events-none')}>

      {/* Search */}
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dash-text-muted)]" />
        <input
          type="text"
          placeholder="Search job requests by title, category, or client…"
          defaultValue={params.get('search') ?? ''}
          onChange={(e) => {
            const val = e.target.value;
            if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
            searchTimerRef.current = setTimeout(() => updateParams({ search: val }), 350);
          }}
          className="input-field !pl-9"
        />
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        <select
          value={params.get('category') ?? ''}
          onChange={(e) => updateParams({ category: e.target.value })}
          className="input-field w-auto text-sm"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <select
          value={params.get('location') ?? ''}
          onChange={(e) => updateParams({ location: e.target.value })}
          className="input-field w-auto text-sm"
        >
          <option value="">All locations</option>
          {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>

        <select
          value={params.get('urgency') ?? ''}
          onChange={(e) => updateParams({ urgency: e.target.value })}
          className="input-field w-auto text-sm"
        >
          <option value="">Any urgency</option>
          <option value="URGENT">Urgent</option>
          <option value="WITHIN_WEEK">Within a week</option>
          <option value="FLEXIBLE">Flexible</option>
        </select>
      </div>

      {/* Filter summary */}
      {hasFilters && (
        <div className="flex items-center gap-2 flex-wrap">
          <SlidersHorizontal size={13} className="text-[var(--dash-text-muted)]" />
          <span className="text-xs text-[var(--dash-text-muted)]">
            {total} result{total !== 1 ? 's' : ''}
          </span>
          <button
            onClick={clearFilters}
            className="flex items-center gap-1 text-xs text-orange-500 hover:text-orange-600 ml-1"
          >
            <X size={12} /> Clear all
          </button>
        </div>
      )}

      {/* Results */}
      {items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No job requests found"
          description="Adjust your filters or check back later."
        />
      ) : (
        <div className="space-y-3">
          {items.map((job) => (
            <div key={job.id} className="card p-5 transition-shadow hover:shadow-md">
              <div className="flex items-start gap-4">
                <Avatar
                  name={job.client.name}
                  src={job.client.avatar}
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-600 dark:bg-blue-950/40"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <h3 className="break-words text-sm font-semibold leading-snug text-[var(--dash-text)]">
                    <Link href={`/dashboard/find-clients/${job.id}`} className="hover:text-orange-600">
                      {job.title}
                    </Link>
                  </h3>
                  <JobBadges job={job} />
                  <p className="line-clamp-2 break-words text-xs leading-relaxed text-[var(--dash-text-muted)]">
                    {job.description}
                  </p>
                  <JobFacts job={job}>
                    <span>by {job.client.name}</span>
                  </JobFacts>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--dash-border)] pt-3">
                <Link
                  href={`/dashboard/find-clients/${job.id}`}
                  className="text-sm font-medium text-orange-500 hover:text-orange-600"
                >
                  View details
                </Link>
                <SendProposalButton job={job} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-1 pt-2">
          <button
            onClick={() => goToPage(page - 1)}
            disabled={page === 1}
            className="px-3 py-1.5 text-sm rounded border border-[var(--dash-border)] text-[var(--dash-text)] hover:bg-[var(--dash-surface-raised)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            ← Prev
          </button>

          {getPageWindow(page, totalPages).map((p, i) =>
            p === '...' ? (
              <span key={`ellipsis-${i}`} className="px-2 text-[var(--dash-text-muted)] text-sm">…</span>
            ) : (
              <button
                key={p}
                onClick={() => goToPage(p)}
                className={cn(
                  'w-8 h-8 text-sm rounded transition-colors',
                  p === page
                    ? 'bg-orange-500 text-white font-semibold'
                    : 'border border-[var(--dash-border)] text-[var(--dash-text)] hover:bg-[var(--dash-surface-raised)]'
                )}
              >
                {p}
              </button>
            )
          )}

          <button
            onClick={() => goToPage(page + 1)}
            disabled={page === totalPages}
            className="px-3 py-1.5 text-sm rounded border border-[var(--dash-border)] text-[var(--dash-text)] hover:bg-[var(--dash-surface-raised)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next →
          </button>
        </div>
      )}

      {/* Page position indicator */}
      {totalPages > 1 && (
        <p className="text-center text-xs text-[var(--dash-text-muted)]">
          Page {page} of {totalPages} · {total} total results
        </p>
      )}
    </div>
  );
}
