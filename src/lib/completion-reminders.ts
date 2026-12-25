import { Resend } from 'resend';
import type { Prisma } from '@/generated/prisma';
import { AUTO_COMPLETE_DAYS, autoCompleteBooking } from '@/src/lib/bookings';
import { prisma } from '@/src/lib/prisma';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const FIRST_REMINDER_DAYS = 3;
const FINAL_REMINDER_DAYS = 6;
const FINAL_NOTICE_HOURS = 20;

const waitingSelect = {
  id: true,
  clientId: true,
  description: true,
  completionRequestedAt: true,
  client: { select: { name: true, email: true } },
  provider: { select: { name: true } },
} satisfies Prisma.BookingSelect;

type WaitingBooking = Prisma.BookingGetPayload<{ select: typeof waitingSelect }>;

async function remind(booking: WaitingBooking, requestedAt: Date, stage: 'first' | 'final') {
  // The request time is part of the key, so finishing the work again after a dispute starts new reminders.
  const dedupeKey = `booking:${booking.id}:${requestedAt.toISOString()}:${stage}`;
  await prisma.notification.createMany({
    data: {
      userId: booking.clientId,
      type: 'BOOKING_UPDATE',
      title: stage === 'final' ? 'Last reminder to confirm the work' : 'Is the work complete?',
      body:
        stage === 'final'
          ? `"${booking.description}" will be completed automatically soon. Confirm it or report a problem now.`
          : `${booking.provider.name} finished "${booking.description}". Please confirm it or report a problem.`,
      actionUrl: '/dashboard/my-hires',
      dedupeKey,
    },
    skipDuplicates: true,
  });
  return prisma.notification.findUniqueOrThrow({ where: { dedupeKey } });
}

type Reminder = Awaited<ReturnType<typeof remind>>;

async function emailReminder({ client }: WaitingBooking, reminder: Reminder) {
  if (reminder.emailedAt || !process.env.RESEND_API_KEY) return;

  // Plain text, because names and job titles are written by users.
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(
    {
      from: 'Servihub <auth@servihub.net>',
      to: client.email,
      subject: reminder.title,
      text: `Hi ${client.name},\n\n${reminder.body}\n\n${process.env.NEXT_PUBLIC_APP_URL}${reminder.actionUrl}\n\nServiHub`,
    },
    { idempotencyKey: reminder.dedupeKey! }
  );
  if (error) throw new Error(`Reminder email failed: ${error.message}`);
  await prisma.notification.update({ where: { id: reminder.id }, data: { emailedAt: new Date() } });
}

/** Safe to run at any time and more than once: reminders have unique keys and completion re-checks the booking. */
export async function processWaitingConfirmations(now = new Date()) {
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);
  const result = { reminded: 0, completed: 0, failed: 0 };

  const waiting = await prisma.booking.findMany({
    where: {
      status: 'COMPLETED_PENDING_CONFIRMATION',
      completionRequestedAt: { lte: daysAgo(FIRST_REMINDER_DAYS) },
    },
    orderBy: { completionRequestedAt: 'asc' },
    select: waitingSelect,
  });

  for (const booking of waiting) {
    try {
      const requestedAt = booking.completionRequestedAt!;
      const isFinal = requestedAt <= daysAgo(FINAL_REMINDER_DAYS);
      const reminder = await remind(booking, requestedAt, isFinal ? 'final' : 'first');

      const deadline = daysAgo(AUTO_COMPLETE_DAYS);
      const warned = isFinal && now.getTime() - reminder.createdAt.getTime() >= FINAL_NOTICE_HOURS * HOUR;
      if (warned && requestedAt <= deadline) {
        if (await autoCompleteBooking(booking.id, deadline)) result.completed += 1;
      } else {
        await emailReminder(booking, reminder);
        result.reminded += 1;
      }
    } catch (error) {
      result.failed += 1;
      console.error(`Completion check failed for booking ${booking.id}:`, error);
    }
  }
  return result;
}
