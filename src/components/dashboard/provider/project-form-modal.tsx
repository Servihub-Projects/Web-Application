'use client';

import { useState, useTransition } from 'react';
import { ImagePlus, Loader2, Star, X } from 'lucide-react';
import { toast } from 'sonner';
import { saveProjectAction } from '@/src/actions/portfolio';
import { NIGERIAN_STATES } from '@/src/lib/constants/currencies';
import { MAX_PROJECT_IMAGES, SERVICE_CATEGORIES } from '@/src/lib/provider-details';
import { uploadImage } from '@/src/lib/upload-image';
import Modal from '../shared/modal';
import type { PortfolioProject, ServiceCategory } from '@/src/lib/types';

interface ProjectFormModalProps {
  project: PortfolioProject | null;
  onClose: () => void;
}

export default function ProjectFormModal({ project, onClose }: ProjectFormModalProps) {
  const [title, setTitle] = useState(project?.title ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [category, setCategory] = useState<ServiceCategory | ''>(project?.category ?? '');
  const [location, setLocation] = useState(project?.location ?? '');
  const [completedOn, setCompletedOn] = useState(project?.completedOn?.slice(0, 10) ?? '');
  const [images, setImages] = useState(project?.images ?? []);
  const [isUploading, startUpload] = useTransition();
  const [isSaving, startSaving] = useTransition();

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const allowed = files.slice(0, MAX_PROJECT_IMAGES - images.length);
    if (allowed.length < files.length) toast.error(`You can add up to ${MAX_PROJECT_IMAGES} photos per project.`);

    startUpload(async () => {
      for (const file of allowed) {
        try {
          const uploaded = await uploadImage(file, 'PORTFOLIO');
          setImages((current) => [...current, { ...uploaded, altText: null }]);
        } catch (error) {
          toast.error(`${file.name}: ${error instanceof Error ? error.message : 'Upload failed.'}`);
        }
      }
    });
  };

  const makeCover = (id: string) => {
    setImages((current) => [
      ...current.filter((image) => image.id === id),
      ...current.filter((image) => image.id !== id),
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startSaving(async () => {
      const result = await saveProjectAction(project?.id ?? null, {
        title,
        description,
        category: category || null,
        location,
        completedOn: completedOn || null,
        images: images.map(({ id, altText }) => ({ fileId: id, altText: altText ?? '' })),
      });
      if ('error' in result) {
        toast.error(result.error);
        return;
      }
      toast.success(project ? 'Project updated.' : 'Project added.');
      onClose();
    });
  };

  return (
    <Modal title={project ? 'Edit project' : 'Add project'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="project-title" className="label">Title</label>
          <input
            id="project-title"
            required
            minLength={5}
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Full rewiring of a 4-bedroom duplex"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="project-description" className="label">Description</label>
          <textarea
            id="project-description"
            required
            minLength={20}
            maxLength={1000}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What did the client need, and what did you do?"
            className="input-field resize-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="project-category" className="label">Category (optional)</label>
            <select
              id="project-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ServiceCategory | '')}
              className="input-field"
            >
              <option value="">Not set</option>
              {SERVICE_CATEGORIES.map((option) => <option key={option}>{option}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="project-location" className="label">Location (optional)</label>
            <select
              id="project-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="input-field"
            >
              <option value="">Not set</option>
              {NIGERIAN_STATES.map((state) => <option key={state}>{state}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="project-completed" className="label">Completed on (optional)</label>
          <input
            id="project-completed"
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            value={completedOn}
            onChange={(e) => setCompletedOn(e.target.value)}
            className="input-field"
          />
        </div>

        <div>
          <p className="label">Photos ({images.length}/{MAX_PROJECT_IMAGES})</p>
          <ul className="space-y-2">
            {images.map((image, index) => (
              <li key={image.id} className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt="" className="h-14 w-14 flex-shrink-0 rounded-lg object-cover" />
                <input
                  aria-label={`Description of photo ${index + 1}`}
                  placeholder="Describe this photo (optional)"
                  maxLength={150}
                  value={image.altText ?? ''}
                  onChange={(e) =>
                    setImages((current) =>
                      current.map((item) => (item.id === image.id ? { ...item, altText: e.target.value } : item))
                    )
                  }
                  className="input-field min-w-0 flex-1"
                />
                <button
                  type="button"
                  onClick={() => makeCover(image.id)}
                  disabled={index === 0}
                  title={index === 0 ? 'Cover photo' : 'Use as cover photo'}
                  aria-label={index === 0 ? 'Cover photo' : `Use photo ${index + 1} as cover`}
                  className="p-1.5 text-[var(--dash-text-muted)]"
                >
                  <Star size={15} className={index === 0 ? 'fill-amber-400 text-amber-400' : ''} />
                </button>
                <button
                  type="button"
                  onClick={() => setImages((current) => current.filter((item) => item.id !== image.id))}
                  aria-label={`Remove photo ${index + 1}`}
                  className="p-1.5 text-[var(--dash-text-muted)] hover:text-red-600"
                >
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
          {images.length < MAX_PROJECT_IMAGES && (
            <label className="mt-2 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--dash-border)] text-sm font-medium text-[var(--dash-text-muted)] focus-within:ring-2 focus-within:ring-orange-400 hover:bg-[var(--dash-bg)]">
              {isUploading ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
              {isUploading ? 'Uploading…' : 'Add photos'}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={isUploading}
                onChange={handleFiles}
                className="sr-only"
              />
            </label>
          )}
        </div>

        <button
          type="submit"
          disabled={isUploading || isSaving}
          className="btn-primary flex min-h-10 w-full items-center justify-center gap-2 px-4 text-sm disabled:opacity-50"
        >
          {isSaving && <Loader2 size={14} className="animate-spin" />}
          {project ? 'Save changes' : 'Add project'}
        </button>
      </form>
    </Modal>
  );
}
