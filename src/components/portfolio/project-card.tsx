import { CalendarDays, MapPin } from 'lucide-react';
import { formatDate } from '@/src/lib/utils';
import type { PortfolioProject } from '@/src/lib/types';

interface ProjectCardProps {
  project: PortfolioProject;
  children?: React.ReactNode;
}

export default function ProjectCard({ project, children }: ProjectCardProps) {
  return (
    <article className="card flex flex-col overflow-hidden">
      {project.images.length > 0 && (
        <div className="flex snap-x snap-mandatory overflow-x-auto bg-[var(--dash-bg)]">
          {project.images.map((image, index) => (
            <a
              key={image.id}
              href={image.url}
              target="_blank"
              rel="noreferrer"
              className="aspect-[4/3] w-full flex-shrink-0 snap-center"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={image.altText ?? `${project.title}, photo ${index + 1}`}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </a>
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dash-text-muted)]">
          {project.category && (
            <span className="rounded-full bg-orange-50 px-2 py-0.5 font-medium text-orange-600 dark:bg-orange-950/30">
              {project.category}
            </span>
          )}
          {project.images.length > 1 && <span>{project.images.length} photos</span>}
        </div>
        <h3 className="mt-2 font-semibold text-[var(--dash-text)]">{project.title}</h3>
        <p className="mt-1.5 flex-1 whitespace-pre-line break-words text-sm leading-relaxed text-[var(--dash-text-muted)]">
          {project.description}
        </p>
        {(project.location || project.completedOn) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--dash-text-muted)]">
            {project.location && (
              <span className="flex items-center gap-1">
                <MapPin size={12} /> {project.location}
              </span>
            )}
            {project.completedOn && (
              <span className="flex items-center gap-1">
                <CalendarDays size={12} /> {formatDate(project.completedOn)}
              </span>
            )}
          </div>
        )}
        {children}
      </div>
    </article>
  );
}
