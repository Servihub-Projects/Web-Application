'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { getCurrentUser, requireAdmin } from '@/src/lib/auth/auth';
import {
  acceptProposal,
  BookingRuleError,
  cancelBooking,
  confirmCompletion,
  hireProvider,
  rejectProposal,
  reportProblem,
  requestCompletion,
  resolveDispute,
  respondToHire,
  sendProposal,
  startWork,
  type RequestInfo,
} from '@/src/lib/bookings';
import { nairaSchema } from '@/src/lib/money';
import { createReview } from '@/src/lib/reviews';
import { getClientIp } from '@/src/lib/rate-limit';
import { roleLabel } from '@/src/lib/utils';
import type { BookingActionResult, SessionUser, UserRole } from '@/src/lib/types';

const bookingIdSchema = z.string().min(1).max(100).regex(/^[\w-]+$/, 'Invalid booking ID.');

const startDateSchema = z
  .string()
  .min(1, 'Choose a start date.')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Choose a valid start date.')
  .refine(
    (value) => Date.parse(value) >= new Date().setUTCHours(0, 0, 0, 0),
    'The start date cannot be in the past.'
  )
  .transform((value) => new Date(value));

async function runBookingAction(
  role: UserRole | null,
  work: (user: SessionUser) => Promise<void>
): Promise<BookingActionResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please sign in to continue.' };
  if (role && user.role !== role) {
    return { success: false, error: `Only ${roleLabel(role).toLowerCase()}s can do this.` };
  }

  try {
    await work(user);
  } catch (error) {
    if (error instanceof BookingRuleError) return { success: false, error: error.message };
    console.error('Booking action error:', error);
    return { success: false, error: 'Something went wrong. Please try again.' };
  }

  revalidatePath('/dashboard', 'layout');
  return { success: true };
}

async function requestInfo(): Promise<RequestInfo> {
  return { ipAddress: await getClientIp(), userAgent: (await headers()).get('user-agent') };
}

function invalidInput(error: z.ZodError): BookingActionResult {
  return { success: false, error: error.issues[0]?.message ?? 'Invalid details.' };
}

const hireSchema = z.object({
  serviceId: z.string().min(1).max(100),
  description: z
    .string()
    .trim()
    .min(20, 'Describe the job in at least 20 characters.')
    .max(1000, 'Keep the job description under 1000 characters.'),
  amount: nairaSchema(),
  startDate: startDateSchema,
});

export async function hireProviderAction(input: z.input<typeof hireSchema>): Promise<BookingActionResult> {
  const parsed = hireSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  const { amount, ...details } = parsed.data;
  return runBookingAction('CLIENT', async (user) => {
    await hireProvider(user, { ...details, amountKobo: amount });
  });
}

const proposalSchema = z.object({
  jobRequestId: z.string().min(1).max(100),
  jobUpdatedAt: z.iso.datetime().transform((value) => new Date(value)),
  message: z
    .string()
    .trim()
    .min(20, 'Write at least 20 characters so the client understands your proposal.')
    .max(1000, 'Keep your proposal under 1000 characters.'),
  amount: nairaSchema(),
  startDate: startDateSchema,
});

export async function sendProposalAction(input: z.input<typeof proposalSchema>): Promise<BookingActionResult> {
  const parsed = proposalSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  const { amount, ...details } = parsed.data;
  return runBookingAction('PROVIDER', async (user) => {
    await sendProposal(user, { ...details, amountKobo: amount });
  });
}

export async function acceptProposalAction(bookingId: string): Promise<BookingActionResult> {
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) return invalidInput(id.error);
  return runBookingAction('CLIENT', (user) => acceptProposal(user, id.data));
}

export async function rejectProposalAction(bookingId: string): Promise<BookingActionResult> {
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) return invalidInput(id.error);
  return runBookingAction('CLIENT', (user) => rejectProposal(user, id.data));
}

export async function acceptBookingAction(bookingId: string): Promise<BookingActionResult> {
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) return invalidInput(id.error);
  return runBookingAction('PROVIDER', (user) => respondToHire(user, id.data, 'ACCEPTED'));
}

export async function declineBookingAction(bookingId: string): Promise<BookingActionResult> {
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) return invalidInput(id.error);
  return runBookingAction('PROVIDER', (user) => respondToHire(user, id.data, 'DECLINED'));
}

const cancelSchema = z.object({
  bookingId: bookingIdSchema,
  jobOutcome: z.enum(['REOPEN', 'CLOSE']).optional(),
  reason: z.string().trim().max(500, 'Keep the reason under 500 characters.').optional(),
});

export async function cancelBookingAction(
  bookingId: string,
  options: Omit<z.input<typeof cancelSchema>, 'bookingId'> = {}
): Promise<BookingActionResult> {
  const parsed = cancelSchema.safeParse({ ...options, bookingId });
  if (!parsed.success) return invalidInput(parsed.error);

  const { bookingId: id, ...cancellation } = parsed.data;
  return runBookingAction(null, async (user) => {
    await cancelBooking(user, id, cancellation, await requestInfo());
  });
}

export async function startWorkAction(bookingId: string): Promise<BookingActionResult> {
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) return invalidInput(id.error);
  return runBookingAction('PROVIDER', async (user) => startWork(user, id.data, await requestInfo()));
}

export async function requestCompletionAction(bookingId: string): Promise<BookingActionResult> {
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) return invalidInput(id.error);
  return runBookingAction('PROVIDER', (user) => requestCompletion(user, id.data));
}

export async function confirmCompletionAction(bookingId: string): Promise<BookingActionResult> {
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) return invalidInput(id.error);
  return runBookingAction('CLIENT', async (user) => confirmCompletion(user, id.data, await requestInfo()));
}

const explanationSchema = z
  .string()
  .trim()
  .min(10, 'Explain in at least 10 characters.')
  .max(1000, 'Keep it under 1000 characters.');

export async function reportProblemAction(bookingId: string, reason: string): Promise<BookingActionResult> {
  const parsed = z.object({ id: bookingIdSchema, reason: explanationSchema }).safeParse({ id: bookingId, reason });
  if (!parsed.success) return invalidInput(parsed.error);
  return runBookingAction('CLIENT', async (user) =>
    reportProblem(user, parsed.data.id, parsed.data.reason, await requestInfo())
  );
}

const reviewSchema = z.object({
  bookingId: bookingIdSchema,
  rating: z.number('Choose a rating.').int().min(1, 'Choose a rating.').max(5),
  comment: z.string().trim().max(1000, 'Keep your review under 1000 characters.').optional(),
});

export async function createReviewAction(input: z.input<typeof reviewSchema>): Promise<BookingActionResult> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  return runBookingAction('CLIENT', (user) => createReview(user, parsed.data));
}

const resolveSchema = z.object({
  bookingId: bookingIdSchema,
  outcome: z.enum(['RESUME', 'COMPLETE', 'CANCEL']),
  note: explanationSchema,
});

export async function resolveDisputeAction(input: z.input<typeof resolveSchema>): Promise<BookingActionResult> {
  await requireAdmin();
  const parsed = resolveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  const { bookingId, ...resolution } = parsed.data;
  return runBookingAction('ADMIN', async (user) =>
    resolveDispute(user, bookingId, resolution, await requestInfo())
  );
}
