'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import type { JobRequestWithClient } from '@/src/lib/types';
import SendProposalModal from './send-proposal-modal';

export default function SendProposalButton({ job }: { job: JobRequestWithClient }) {
  const [open, setOpen] = useState(false);

  if (job.hasOpenProposal) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-4 py-2 text-sm font-medium text-green-700 dark:bg-green-950/30">
        <Check size={15} /> Proposal sent
      </span>
    );
  }
  if (job.status !== 'OPEN') {
    return <span className="text-sm text-[var(--dash-text-muted)]">No longer accepting proposals</span>;
  }
  if (job.proposalsLeft === 0) {
    return <span className="text-sm text-[var(--dash-text-muted)]">Proposal limit reached</span>;
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-primary px-5 py-2 text-sm">
        Send Proposal
      </button>
      {open && <SendProposalModal job={job} onClose={() => setOpen(false)} />}
    </>
  );
}
