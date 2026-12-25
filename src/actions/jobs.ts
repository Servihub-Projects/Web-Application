'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { BookingRuleError, closeJob, deleteJob, reopenJob, updateJob } from '@/src/lib/bookings';
import { koboToDecimal, nairaSchema } from '@/src/lib/money';
import { prisma } from '@/src/lib/prisma';

export type JobActionResult = { error: string } | { success: true };

const jobIdSchema = z.string().min(1).max(100).regex(/^[\w-]+$/);

const SERVICE_CATEGORIES = [
  'Electrical', 'Plumbing', 'Carpentry', 'Painting', 'Masonry',
  'Interior Design', 'Landscaping', 'Cleaning', 'Security', 'HVAC', 'Roofing', 'Tiling',
] as const;

const jobSchema = z
  .object({
    title: z.string().trim().min(5, 'Title must be at least 5 characters.').max(100),
    description: z.string().trim().min(20, 'Please provide more detail (min 20 characters).').max(1000),
    category: z.enum(SERVICE_CATEGORIES),
    budgetMin: nairaSchema(0).default(0),
    budgetMax: nairaSchema(0).default(0),
    location: z.string().min(1, 'Select a location.'),
    urgency: z.enum(['FLEXIBLE', 'WITHIN_WEEK', 'URGENT']),
  })
  .refine(
    (d) => d.budgetMax === 0 || d.budgetMax >= d.budgetMin,
    { message: 'Max budget must be ≥ min budget.', path: ['budgetMax'] }
  );

function parseJobForm(formData: FormData) {
  const parsed = jobSchema.safeParse({
    title: formData.get('title'),
    description: formData.get('description'),
    category: formData.get('category'),
    budgetMin: formData.get('budgetMin') || undefined,
    budgetMax: formData.get('budgetMax') || undefined,
    location: formData.get('location'),
    urgency: formData.get('urgency'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input.' };
  }

  const { budgetMin, budgetMax, ...details } = parsed.data;
  return {
    details: { ...details, budgetMin: koboToDecimal(budgetMin), budgetMax: koboToDecimal(budgetMax) },
  };
}

export async function createJobAction(formData: FormData): Promise<JobActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Not authenticated.' };
  if (user.role !== 'CLIENT') return { error: 'Only clients can post jobs.' };

  const job = parseJobForm(formData);
  if (job.error !== undefined) return { error: job.error };

  try {
    await prisma.jobRequest.create({
      data: {
        ...job.details,
        clientId: user.id,
        status: 'OPEN',
      },
    });
  } catch {
    return { error: 'Failed to create job. Please try again.' };
  }

  revalidatePath('/dashboard/jobs');
  return { success: true };
}

async function changeJob(
  jobId: string,
  change: (clientId: string, jobId: string) => Promise<void>
): Promise<JobActionResult> {
  const parsed = jobIdSchema.safeParse(jobId);
  if (!parsed.success) return { error: 'Invalid job ID.' };

  const user = await getCurrentUser();
  if (!user) return { error: 'Not authenticated.' };

  try {
    await change(user.id, parsed.data);
  } catch (error) {
    if (error instanceof BookingRuleError) return { error: error.message };
    console.error('Job action error:', error);
    return { error: 'Something went wrong. Please try again.' };
  }

  revalidatePath('/dashboard', 'layout');
  return { success: true };
}

export async function updateJobAction(jobId: string, formData: FormData): Promise<JobActionResult> {
  const job = parseJobForm(formData);
  if (job.error !== undefined) return { error: job.error };
  return changeJob(jobId, (clientId, id) => updateJob(clientId, id, job.details));
}

export async function closeJobAction(jobId: string): Promise<JobActionResult> {
  return changeJob(jobId, closeJob);
}

export async function reopenJobAction(jobId: string): Promise<JobActionResult> {
  return changeJob(jobId, reopenJob);
}

export async function deleteJobAction(jobId: string): Promise<JobActionResult> {
  return changeJob(jobId, deleteJob);
}
