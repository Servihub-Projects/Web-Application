'use client';

import { useState } from 'react';
import { Inbox } from 'lucide-react';
import type { BookingWithDetails } from '@/src/lib/types';
import EmptyState from '../shared/empty-state';
import ProposalCard from './proposal-card';

const SORTS = {
  newest: { label: 'Newest first', compare: (a, b) => b.createdAt.localeCompare(a.createdAt) },
  price: { label: 'Lowest price', compare: (a, b) => a.totalAmount - b.totalAmount },
  start: { label: 'Earliest start', compare: (a, b) => a.startDate.localeCompare(b.startDate) },
} satisfies Record<string, { label: string; compare: (a: BookingWithDetails, b: BookingWithDetails) => number }>;

export default function JobProposals({ proposals }: { proposals: BookingWithDetails[] }) {
  const [sort, setSort] = useState<keyof typeof SORTS>('newest');

  const waiting = proposals.filter((p) => p.status === 'PROPOSAL_SENT').sort(SORTS[sort].compare);
  const ended = proposals.filter((p) => p.status === 'DECLINED' || p.status === 'CANCELLED');
  const hired = proposals.filter((p) => !waiting.includes(p) && !ended.includes(p));

  if (proposals.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="No proposals yet"
        description="Proposals from providers will appear here."
      />
    );
  }

  return (
    <div className="space-y-6">
      {hired.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[var(--dash-text)]">Hired provider</h2>
          {hired.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} />)}
        </section>
      )}

      {waiting.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--dash-text)]">
              Waiting for your answer ({waiting.length})
            </h2>
            {waiting.length > 1 && (
              <select
                aria-label="Sort proposals"
                value={sort}
                onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}
                className="input-field !w-auto text-sm"
              >
                {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
              </select>
            )}
          </div>
          {waiting.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} />)}
        </section>
      )}

      {ended.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[var(--dash-text)]">Past proposals ({ended.length})</h2>
          {ended.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} />)}
        </section>
      )}
    </div>
  );
}
