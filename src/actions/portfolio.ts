'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { deleteUnusedFiles } from '@/src/lib/files';
import { deleteProject, PortfolioError, saveProject } from '@/src/lib/portfolio';
import { MAX_PROJECT_IMAGES, SERVICE_CATEGORIES } from '@/src/lib/provider-details';

export type PortfolioActionResult = { error: string } | { success: true };

const idSchema = z.string().min(1).max(100);

const projectSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters.').max(100),
  description: z
    .string()
    .trim()
    .min(20, 'Describe the project in at least 20 characters.')
    .max(1000, 'Keep the description under 1000 characters.'),
  category: z.enum(SERVICE_CATEGORIES).nullable(),
  location: z.string().trim().max(80).transform((value) => value || null),
  completedOn: z.iso
    .date('Choose a valid completion date.')
    .transform((value) => new Date(value))
    .refine((date) => date.getTime() <= Date.now(), 'The completion date cannot be in the future.')
    .nullable(),
  images: z
    .array(
      z.object({
        fileId: idSchema,
        altText: z.string().trim().max(150).transform((value) => value || null),
      })
    )
    .max(MAX_PROJECT_IMAGES, `You can add up to ${MAX_PROJECT_IMAGES} photos per project.`)
    .refine((images) => new Set(images.map((image) => image.fileId)).size === images.length, 'A photo was added twice.'),
});

export type ProjectFormInput = z.input<typeof projectSchema>;

async function changePortfolio(
  change: (providerId: string) => Promise<string[]>
): Promise<PortfolioActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Please sign in to continue.' };
  if (user.role !== 'PROVIDER') return { error: 'Only providers have a portfolio.' };

  try {
    const removedFileIds = await change(user.id);
    if (removedFileIds.length > 0) {
      after(() => deleteUnusedFiles(user.id, { id: { in: removedFileIds } }));
    }
  } catch (error) {
    if (error instanceof PortfolioError) return { error: error.message };
    console.error('Portfolio action error:', error);
    return { error: 'Something went wrong. Please try again.' };
  }

  revalidatePath('/dashboard/portfolio');
  return { success: true };
}

export async function saveProjectAction(
  projectId: string | null,
  input: ProjectFormInput
): Promise<PortfolioActionResult> {
  const id = idSchema.nullable().safeParse(projectId);
  if (!id.success) return { error: 'Project not found.' };
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid details.' };

  return changePortfolio((providerId) => saveProject(providerId, id.data, parsed.data));
}

export async function deleteProjectAction(projectId: string): Promise<PortfolioActionResult> {
  const id = idSchema.safeParse(projectId);
  if (!id.success) return { error: 'Project not found.' };

  return changePortfolio((providerId) => deleteProject(providerId, id.data));
}
