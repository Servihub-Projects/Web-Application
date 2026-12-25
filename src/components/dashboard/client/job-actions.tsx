'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Copy, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { closeJobAction, deleteJobAction, reopenJobAction, type JobActionResult } from '@/src/actions/jobs';
import type { ClientJob } from '@/src/lib/types';
import PostJobModal from './post-job-modal';

const BUTTON =
  'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50';
const NEUTRAL = 'text-[var(--dash-text-muted)] hover:bg-[var(--dash-bg)] hover:text-[var(--dash-text)]';

export default function JobActions({ job }: { job: ClientJob }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [isPending, startTransition] = useTransition();

  const run = (action: (jobId: string) => Promise<JobActionResult>, successMessage: string) => {
    startTransition(async () => {
      const result = await action(job.id);
      if ('error' in result) {
        toast.error(result.error);
        return;
      }
      toast.success(successMessage);
      if (action === deleteJobAction) router.replace('/dashboard/jobs');
    });
  };

  const handleEdit = () => {
    if (job.openProposalCount > 0) {
      toast.error('Accept or decline the waiting proposals before editing this job.');
    } else {
      setEditing(true);
    }
  };

  const handleClose = () => {
    const waiting = job.openProposalCount;
    if (waiting > 0 && !confirm(`Close this job? ${waiting} waiting proposal${waiting === 1 ? '' : 's'} will be declined.`)) {
      return;
    }
    run(closeJobAction, 'Job closed.');
  };

  const handleDelete = () => {
    if (confirm('Delete this job listing? This cannot be undone.')) run(deleteJobAction, 'Job deleted.');
  };

  if (job.status === 'ASSIGNED') return null;
  if (job.status === 'COMPLETED') {
    return (
      <>
        <button type="button" onClick={() => setEditing(true)} className={`${BUTTON} ${NEUTRAL}`}>
          <Copy size={13} /> Post a similar job
        </button>
        {editing && (
          <PostJobModal
            copyFrom={job}
            onClose={() => setEditing(false)}
            onSuccess={() => {
              setEditing(false);
              toast.success('Job posted.');
              router.push('/dashboard/jobs');
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={handleEdit} disabled={isPending} className={`${BUTTON} ${NEUTRAL}`}>
        <Pencil size={13} /> Edit
      </button>
      {job.status === 'OPEN' ? (
        <button type="button" onClick={handleClose} disabled={isPending} className={`${BUTTON} ${NEUTRAL}`}>
          <Archive size={13} /> Close listing
        </button>
      ) : (
        <button
          type="button"
          onClick={() => run(reopenJobAction, 'Job reopened.')}
          disabled={isPending}
          className={`${BUTTON} text-green-600 hover:bg-green-50 hover:text-green-700 dark:hover:bg-green-950/20`}
        >
          <ArchiveRestore size={13} /> Reopen
        </button>
      )}
      {job.proposalCount === 0 && (
        <button
          type="button"
          onClick={handleDelete}
          disabled={isPending}
          className={`${BUTTON} text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/20`}
        >
          <Trash2 size={13} /> Delete
        </button>
      )}

      {editing && (
        <PostJobModal
          job={job}
          onClose={() => setEditing(false)}
          onSuccess={() => {
            setEditing(false);
            toast.success('Job updated.');
          }}
        />
      )}
    </div>
  );
}
