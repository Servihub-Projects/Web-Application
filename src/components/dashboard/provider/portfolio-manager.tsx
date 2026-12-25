'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Images, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { deleteProjectAction } from '@/src/actions/portfolio';
import ProjectCard from '@/src/components/portfolio/project-card';
import { MAX_PORTFOLIO_PROJECTS } from '@/src/lib/provider-details';
import EmptyState from '../shared/empty-state';
import ProjectFormModal from './project-form-modal';
import type { PortfolioProject } from '@/src/lib/types';

interface PortfolioManagerProps {
  providerId: string;
  projects: PortfolioProject[];
}

export default function PortfolioManager({ providerId, projects }: PortfolioManagerProps) {
  const [editing, setEditing] = useState<PortfolioProject | 'new' | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleDelete = (project: PortfolioProject) => {
    if (!confirm(`Delete "${project.title}" and its photos? This cannot be undone.`)) return;
    startTransition(async () => {
      const result = await deleteProjectAction(project.id);
      if ('error' in result) toast.error(result.error);
      else toast.success('Project deleted.');
    });
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--dash-text)]">Portfolio</h1>
          <p className="text-sm text-[var(--dash-text-muted)] mt-0.5">
            Show clients your past work.{' '}
            <Link href={`/providers/${providerId}`} className="font-medium text-orange-500 hover:text-orange-600">
              View public profile
            </Link>
          </p>
        </div>
        <button
          onClick={() => setEditing('new')}
          disabled={projects.length >= MAX_PORTFOLIO_PROJECTS}
          className="btn-primary flex min-h-10 items-center gap-1.5 px-4 text-sm disabled:opacity-50"
        >
          <Plus size={15} /> Add project
        </button>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={Images}
          title="No projects yet"
          description="Add photos and details of work you are proud of."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project}>
              <div className="mt-4 flex gap-2 border-t border-[var(--dash-border)] pt-3">
                <button
                  onClick={() => setEditing(project)}
                  className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--dash-text-muted)] transition-colors hover:bg-[var(--dash-bg)] hover:text-[var(--dash-text)]"
                >
                  <Pencil size={13} /> Edit
                </button>
                <button
                  onClick={() => handleDelete(project)}
                  disabled={isPending}
                  className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </ProjectCard>
          ))}
        </div>
      )}

      {editing && (
        <ProjectFormModal project={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
