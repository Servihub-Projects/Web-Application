import type { BookingStatus, Prisma } from '@/generated/prisma';
import { koboToDecimal, platformFeeKobo } from '@/src/lib/money';
import { prisma } from '@/src/lib/prisma';

type Tx = Prisma.TransactionClient;
type Actor = { id: string; name: string };
export type RequestInfo = { ipAddress: string; userAgent: string | null };

/** What happens to the job when its customer cancels an accepted booking. */
export type JobOutcome = 'REOPEN' | 'CLOSE';

export type DisputeOutcome = 'RESUME' | 'COMPLETE' | 'CANCEL';

/** A broken business rule. The message is safe to show to users. */
export class BookingRuleError extends Error {}

export const MAX_PROPOSALS_PER_JOB = 3;
export const AUTO_COMPLETE_DAYS = 7;

export const ACTIVE_HIRE_STATUSES: BookingStatus[] = [
  'PENDING',
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED_PENDING_CONFIRMATION',
  'DISPUTED',
];

const JOB_HOLDING_STATUSES: BookingStatus[] = [
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED_PENDING_CONFIRMATION',
  'DISPUTED',
  'COMPLETED',
];

const CLIENT_CANCELLABLE: BookingStatus[] = ['PENDING', 'ACCEPTED'];
const PROVIDER_CANCELLABLE: BookingStatus[] = ['PROPOSAL_SENT', 'ACCEPTED', 'IN_PROGRESS', 'DISPUTED'];

// Every change that involves a job locks the job row before its bookings. Keeping that order
// makes competing requests run one after another and avoids deadlocks.
async function lockJob(tx: Tx, jobRequestId: string) {
  const [job] = await tx.$queryRaw<
    { id: string; clientId: string; title: string; category: string; status: string; updatedAt: Date }[]
  >`SELECT id, "clientId", title, category, status::text, "updatedAt" FROM "JobRequest" WHERE id = ${jobRequestId} FOR UPDATE`;
  return job ?? null;
}

async function lockOwnedJob(tx: Tx, clientId: string, jobRequestId: string) {
  const job = await lockJob(tx, jobRequestId);
  if (!job || job.clientId !== clientId) throw new BookingRuleError('Job not found.');
  return job;
}

async function moveBooking(
  tx: Tx,
  bookingId: string,
  from: BookingStatus,
  data: Prisma.BookingUpdateManyMutationInput
) {
  const { count } = await tx.booking.updateMany({ where: { id: bookingId, status: from }, data });
  if (count !== 1) {
    throw new BookingRuleError('This booking has just changed. Refresh the page and try again.');
  }
}

function notify(tx: Tx, data: Prisma.NotificationUncheckedCreateInput) {
  return tx.notification.create({ data });
}

function audit(
  tx: Tx,
  bookingId: string,
  action: string,
  metadata: Prisma.InputJsonObject,
  actorUserId: string | null = null,
  request?: RequestInfo
) {
  return tx.auditLog.create({
    data: { entityType: 'Booking', entityId: bookingId, action, metadata, actorUserId, ...request },
  });
}

async function finishJob(tx: Tx, jobRequestId: string | null, status: 'COMPLETED' | 'CLOSED') {
  if (!jobRequestId) return;
  await tx.jobRequest.updateMany({ where: { id: jobRequestId, status: 'ASSIGNED' }, data: { status } });
}

async function declineOpenProposals(tx: Tx, jobRequestId: string, body: string) {
  const declined = await tx.booking.updateManyAndReturn({
    where: { jobRequestId, status: 'PROPOSAL_SENT' },
    data: { status: 'DECLINED' },
    select: { providerId: true },
  });
  await tx.notification.createMany({
    data: declined.map(({ providerId }) => ({
      userId: providerId,
      type: 'BOOKING_DECLINED' as const,
      title: 'Proposal closed',
      body,
      actionUrl: `/dashboard/find-clients/${jobRequestId}`,
    })),
  });
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

export async function hireProvider(
  client: Actor,
  input: { serviceId: string; description: string; amountKobo: number; startDate: Date }
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // Locking the service stops two simultaneous requests from both passing the duplicate check.
    const [service] = await tx.$queryRaw<
      { id: string; providerId: string; title: string; isActive: boolean }[]
    >`SELECT id, "providerId", title, "isActive" FROM "Service" WHERE id = ${input.serviceId} FOR UPDATE`;
    if (!service?.isActive) throw new BookingRuleError('This service is no longer available.');
    if (service.providerId === client.id) throw new BookingRuleError('You cannot hire yourself.');

    const active = await tx.booking.count({
      where: {
        clientId: client.id,
        serviceId: service.id,
        initiatedBy: 'CLIENT',
        status: { in: ACTIVE_HIRE_STATUSES },
      },
    });
    if (active > 0) throw new BookingRuleError('You already have an active booking for this service.');

    const booking = await tx.booking.create({
      data: {
        serviceId: service.id,
        clientId: client.id,
        providerId: service.providerId,
        status: 'PENDING',
        initiatedBy: 'CLIENT',
        totalAmount: koboToDecimal(input.amountKobo),
        platformFee: koboToDecimal(platformFeeKobo(input.amountKobo)),
        description: input.description,
        startDate: input.startDate,
      },
    });
    await notify(tx, {
      userId: service.providerId,
      type: 'BOOKING_REQUEST',
      title: 'New booking request',
      body: `${client.name} wants to hire you for "${service.title}".`,
      actionUrl: '/dashboard/bookings',
    });
    return booking.id;
  });
}

async function findProposalService(tx: Tx, providerId: string, category: string) {
  const services = await tx.service.findMany({
    where: { providerId, isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true, category: true },
  });
  return services.find((service) => service.category === category) ?? services[0];
}

export async function sendProposal(
  provider: Actor,
  input: { jobRequestId: string; jobUpdatedAt: Date; message: string; amountKobo: number; startDate: Date }
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const job = await lockJob(tx, input.jobRequestId);
    if (!job) throw new BookingRuleError('This job request is no longer available.');
    if (job.status !== 'OPEN') {
      throw new BookingRuleError('This job request is no longer accepting proposals.');
    }
    if (job.clientId === provider.id) {
      throw new BookingRuleError('You cannot propose on your own job request.');
    }
    // A quote must match the job the provider read, not one the client has edited since.
    if (job.updatedAt.getTime() !== input.jobUpdatedAt.getTime()) {
      throw new BookingRuleError('The client has updated this job. Refresh the page and review it before sending.');
    }

    const previous = await tx.booking.findMany({
      where: { jobRequestId: job.id, providerId: provider.id, initiatedBy: 'PROVIDER' },
      select: { status: true },
    });
    if (previous.some(({ status }) => status === 'PROPOSAL_SENT')) {
      throw new BookingRuleError('You have already sent a proposal for this job.');
    }
    if (previous.length >= MAX_PROPOSALS_PER_JOB) {
      throw new BookingRuleError(`You can send at most ${MAX_PROPOSALS_PER_JOB} proposals for one job.`);
    }

    const service = await findProposalService(tx, provider.id, job.category);
    if (!service) throw new BookingRuleError('Add a service to your profile before sending proposals.');

    const booking = await tx.booking.create({
      data: {
        serviceId: service.id,
        clientId: job.clientId,
        providerId: provider.id,
        status: 'PROPOSAL_SENT',
        initiatedBy: 'PROVIDER',
        totalAmount: koboToDecimal(input.amountKobo),
        platformFee: koboToDecimal(platformFeeKobo(input.amountKobo)),
        description: job.title,
        proposalMessage: input.message,
        jobRequestId: job.id,
        startDate: input.startDate,
      },
    });
    await notify(tx, {
      userId: job.clientId,
      type: 'BOOKING_REQUEST',
      title: 'New proposal received',
      body: `${provider.name} sent a proposal for "${job.title}".`,
      actionUrl: `/dashboard/jobs/${job.id}`,
    });
    return booking.id;
  });
}

export async function acceptProposal(client: Actor, bookingId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, clientId: client.id, initiatedBy: 'PROVIDER' },
      select: { id: true, providerId: true, jobRequestId: true },
    });
    if (!booking) throw new BookingRuleError('Proposal not found.');

    const job = booking.jobRequestId ? await lockJob(tx, booking.jobRequestId) : null;
    if (job && job.status !== 'OPEN') {
      throw new BookingRuleError('This job is no longer open, so the proposal cannot be accepted.');
    }

    await moveBooking(tx, booking.id, 'PROPOSAL_SENT', { status: 'ACCEPTED' });
    await notify(tx, {
      userId: booking.providerId,
      type: 'BOOKING_ACCEPTED',
      title: 'Proposal accepted',
      body: `${client.name} accepted your proposal. You can start coordinating the work.`,
      actionUrl: '/dashboard/bookings',
    });

    if (job) {
      await tx.jobRequest.update({ where: { id: job.id }, data: { status: 'ASSIGNED' } });
      await declineOpenProposals(tx, job.id, `The client chose another provider for "${job.title}".`);
    }
  });
}

export async function rejectProposal(client: Actor, bookingId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, clientId: client.id, initiatedBy: 'PROVIDER' },
      select: { id: true, providerId: true, description: true, jobRequestId: true },
    });
    if (!booking) throw new BookingRuleError('Proposal not found.');

    await moveBooking(tx, booking.id, 'PROPOSAL_SENT', { status: 'DECLINED' });
    await notify(tx, {
      userId: booking.providerId,
      type: 'BOOKING_DECLINED',
      title: 'Proposal declined',
      body: `${client.name} declined your proposal for "${booking.description}".`,
      actionUrl: booking.jobRequestId
        ? `/dashboard/find-clients/${booking.jobRequestId}`
        : '/dashboard/find-clients',
    });
  });
}

export async function respondToHire(
  provider: Actor,
  bookingId: string,
  response: 'ACCEPTED' | 'DECLINED'
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, providerId: provider.id, initiatedBy: 'CLIENT' },
      select: { id: true, clientId: true, description: true },
    });
    if (!booking) throw new BookingRuleError('Booking not found.');

    await moveBooking(tx, booking.id, 'PENDING', { status: response });
    const accepted = response === 'ACCEPTED';
    await notify(tx, {
      userId: booking.clientId,
      type: accepted ? 'BOOKING_ACCEPTED' : 'BOOKING_DECLINED',
      title: accepted ? 'Booking accepted' : 'Booking declined',
      body: accepted
        ? `${provider.name} accepted your booking for "${booking.description}".`
        : `${provider.name} could not take on "${booking.description}".`,
      actionUrl: accepted ? '/dashboard/my-hires' : '/dashboard/discover',
    });
  });
}

const bookingSelect = {
  id: true,
  status: true,
  clientId: true,
  providerId: true,
  description: true,
  jobRequestId: true,
  disputedAt: true,
  disputeReason: true,
} satisfies Prisma.BookingSelect;

type BookingRow = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;

function auditDisputeEnd(
  tx: Tx,
  booking: BookingRow,
  outcome: DisputeOutcome,
  actorId: string,
  note?: string,
  request?: RequestInfo
) {
  return audit(
    tx,
    booking.id,
    'DISPUTE_RESOLVED',
    {
      outcome,
      note: note ?? null,
      reason: booking.disputeReason,
      disputedAt: booking.disputedAt?.toISOString() ?? null,
    },
    actorId,
    request
  );
}

async function findOwnBooking(tx: Tx, userId: string, bookingId: string) {
  const booking = await tx.booking.findFirst({
    where: { id: bookingId, OR: [{ clientId: userId }, { providerId: userId }] },
    select: bookingSelect,
  });
  if (!booking) throw new BookingRuleError('Booking not found.');
  return booking;
}

export async function cancelBooking(
  actor: Actor,
  bookingId: string,
  { jobOutcome, reason }: { jobOutcome?: JobOutcome; reason?: string } = {},
  request?: RequestInfo
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await findOwnBooking(tx, actor.id, bookingId);
    const isClient = booking.clientId === actor.id;

    if (!(isClient ? CLIENT_CANCELLABLE : PROVIDER_CANCELLABLE).includes(booking.status)) {
      throw new BookingRuleError('This booking can no longer be cancelled.');
    }

    const wasAccepted = JOB_HOLDING_STATUSES.includes(booking.status);
    if (wasAccepted && !isClient && !reason) {
      throw new BookingRuleError('Tell the client why you are cancelling.');
    }
    if (wasAccepted && isClient && booking.jobRequestId && !jobOutcome) {
      throw new BookingRuleError('Choose whether to reopen or close the job.');
    }

    if (booking.jobRequestId) await lockJob(tx, booking.jobRequestId);
    await moveBooking(tx, booking.id, booking.status, {
      status: 'CANCELLED',
      cancelledAt: new Date(),
      cancelledReason: reason,
    });
    if (booking.status === 'DISPUTED') {
      await auditDisputeEnd(tx, booking, 'CANCEL', actor.id, reason, request);
    }

    // Only the client can put a job back on the market, so a provider cancelling closes it.
    const jobClosedByProvider = wasAccepted && !isClient && booking.jobRequestId !== null;
    if (wasAccepted && booking.jobRequestId) {
      await tx.jobRequest.updateMany({
        where: { id: booking.jobRequestId, status: 'ASSIGNED' },
        data: { status: isClient && jobOutcome === 'REOPEN' ? 'OPEN' : 'CLOSED' },
      });
    }

    const body = `${actor.name} cancelled "${booking.description}".${reason ? ` Reason: ${reason}` : ''}`;
    await notify(tx, {
      userId: isClient ? booking.providerId : booking.clientId,
      type: 'BOOKING_DECLINED',
      title: booking.status === 'PROPOSAL_SENT' ? 'Proposal withdrawn' : 'Booking cancelled',
      body: jobClosedByProvider ? `${body} You can reopen the job to find another provider.` : body,
      actionUrl: isClient
        ? '/dashboard/bookings'
        : booking.jobRequestId ? `/dashboard/jobs/${booking.jobRequestId}` : '/dashboard/my-hires',
    });
  });
}

async function findProviderBooking(tx: Tx, providerId: string, bookingId: string) {
  const booking = await findOwnBooking(tx, providerId, bookingId);
  if (booking.providerId !== providerId) throw new BookingRuleError('Only the provider can do this.');
  return booking;
}

async function findClientBooking(tx: Tx, clientId: string, bookingId: string) {
  const booking = await findOwnBooking(tx, clientId, bookingId);
  if (booking.clientId !== clientId) throw new BookingRuleError('Only the client can do this.');
  return booking;
}

/** Starts accepted work, or restarts disputed work once the provider agrees to put it right. */
export async function startWork(provider: Actor, bookingId: string, request?: RequestInfo): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await findProviderBooking(tx, provider.id, bookingId);
    if (booking.status !== 'ACCEPTED' && booking.status !== 'DISPUTED') {
      throw new BookingRuleError('Only accepted or disputed bookings can be started.');
    }

    await moveBooking(tx, booking.id, booking.status, { status: 'IN_PROGRESS' });
    const wasDisputed = booking.status === 'DISPUTED';
    if (wasDisputed) await auditDisputeEnd(tx, booking, 'RESUME', provider.id, undefined, request);
    await notify(tx, {
      userId: booking.clientId,
      type: 'BOOKING_UPDATE',
      title: wasDisputed ? 'Provider is fixing the problem' : 'Work started',
      body: wasDisputed
        ? `${provider.name} agreed to put "${booking.description}" right.`
        : `${provider.name} started work on "${booking.description}".`,
      actionUrl: '/dashboard/my-hires',
    });
  });
}

export async function requestCompletion(provider: Actor, bookingId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await findProviderBooking(tx, provider.id, bookingId);
    if (booking.status !== 'IN_PROGRESS') {
      throw new BookingRuleError('Only work in progress can be marked as finished.');
    }

    await moveBooking(tx, booking.id, 'IN_PROGRESS', {
      status: 'COMPLETED_PENDING_CONFIRMATION',
      completionRequestedAt: new Date(),
    });
    await notify(tx, {
      userId: booking.clientId,
      type: 'BOOKING_UPDATE',
      title: 'Please confirm the work is complete',
      body: `${provider.name} finished "${booking.description}". Confirm it or report a problem within ${AUTO_COMPLETE_DAYS} days.`,
      actionUrl: '/dashboard/my-hires',
    });
  });
}

export async function confirmCompletion(client: Actor, bookingId: string, request?: RequestInfo): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await findClientBooking(tx, client.id, bookingId);
    if (booking.status !== 'COMPLETED_PENDING_CONFIRMATION' && booking.status !== 'DISPUTED') {
      throw new BookingRuleError('The provider has not marked this work as finished yet.');
    }

    if (booking.jobRequestId) await lockJob(tx, booking.jobRequestId);
    await moveBooking(tx, booking.id, booking.status, { status: 'COMPLETED', completionDate: new Date() });
    await finishJob(tx, booking.jobRequestId, 'COMPLETED');
    if (booking.status === 'DISPUTED') {
      await auditDisputeEnd(tx, booking, 'COMPLETE', client.id, undefined, request);
    }
    await notify(tx, {
      userId: booking.providerId,
      type: 'BOOKING_COMPLETED',
      title: 'Job completed',
      body: `${client.name} confirmed that "${booking.description}" is complete.`,
      actionUrl: '/dashboard/bookings',
    });
  });
}

export async function reportProblem(
  client: Actor,
  bookingId: string,
  reason: string,
  request?: RequestInfo
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await findClientBooking(tx, client.id, bookingId);
    if (booking.status !== 'IN_PROGRESS' && booking.status !== 'COMPLETED_PENDING_CONFIRMATION') {
      throw new BookingRuleError('You can only report a problem while work is in progress or awaiting confirmation.');
    }

    await moveBooking(tx, booking.id, booking.status, {
      status: 'DISPUTED',
      disputedAt: new Date(),
      disputeReason: reason,
    });
    await audit(tx, booking.id, 'DISPUTE_OPENED', { reason, previousStatus: booking.status }, client.id, request);

    const admins = await tx.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    const message = {
      type: 'BOOKING_DISPUTED' as const,
      title: 'Problem reported',
      body: `${client.name} reported a problem with "${booking.description}".`,
    };
    await tx.notification.createMany({
      data: [
        { ...message, userId: booking.providerId, actionUrl: '/dashboard/bookings' },
        ...admins.map(({ id }) => ({ ...message, userId: id, actionUrl: '/dashboard/disputes' })),
      ],
    });
  });
}

/** Callers must check that the user is an admin first. */
export async function resolveDispute(
  admin: Actor,
  bookingId: string,
  { outcome, note }: { outcome: DisputeOutcome; note: string },
  request?: RequestInfo
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, select: bookingSelect });
    if (!booking) throw new BookingRuleError('Booking not found.');
    if (booking.clientId === admin.id || booking.providerId === admin.id) {
      throw new BookingRuleError('You cannot resolve a dispute you are part of.');
    }

    if (booking.jobRequestId) await lockJob(tx, booking.jobRequestId);
    const changes = {
      RESUME: { status: 'IN_PROGRESS' },
      COMPLETE: { status: 'COMPLETED', completionDate: new Date() },
      CANCEL: { status: 'CANCELLED', cancelledAt: new Date(), cancelledReason: note },
    } satisfies Record<DisputeOutcome, Prisma.BookingUpdateManyMutationInput>;
    await moveBooking(tx, booking.id, 'DISPUTED', changes[outcome]);
    if (outcome !== 'RESUME') {
      await finishJob(tx, booking.jobRequestId, outcome === 'COMPLETE' ? 'COMPLETED' : 'CLOSED');
    }
    await auditDisputeEnd(tx, booking, outcome, admin.id, note, request);

    const result = {
      RESUME: 'The work should continue.',
      COMPLETE: 'The booking is now complete.',
      CANCEL: 'The booking was cancelled.',
    }[outcome];
    const message = {
      type: 'BOOKING_UPDATE' as const,
      title: 'Dispute resolved',
      body: `ServiHub reviewed "${booking.description}". ${result} Note: ${note}`,
    };
    const canReopen = outcome === 'CANCEL' && booking.jobRequestId;
    await tx.notification.createMany({
      data: [
        {
          ...message,
          userId: booking.clientId,
          body: canReopen ? `${message.body} You can reopen the job to find another provider.` : message.body,
          actionUrl: canReopen ? `/dashboard/jobs/${booking.jobRequestId}` : '/dashboard/my-hires',
        },
        { ...message, userId: booking.providerId, actionUrl: '/dashboard/bookings' },
      ],
    });
  });
}

/** Completes work the client never answered. Returns false if the booking no longer qualifies. */
export async function autoCompleteBooking(bookingId: string, requestedBefore: Date): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: bookingSelect });
    if (booking.jobRequestId) await lockJob(tx, booking.jobRequestId);

    const { count } = await tx.booking.updateMany({
      where: {
        id: booking.id,
        status: 'COMPLETED_PENDING_CONFIRMATION',
        completionRequestedAt: { lte: requestedBefore },
      },
      data: { status: 'COMPLETED', completionDate: new Date() },
    });
    if (count === 0) return false;

    await finishJob(tx, booking.jobRequestId, 'COMPLETED');
    await audit(tx, booking.id, 'BOOKING_AUTO_COMPLETED', { waitedDays: AUTO_COMPLETE_DAYS });
    const message = {
      type: 'BOOKING_COMPLETED' as const,
      title: 'Job completed automatically',
      body: `"${booking.description}" was completed because no answer was given within ${AUTO_COMPLETE_DAYS} days.`,
    };
    await tx.notification.createMany({
      data: [
        { ...message, userId: booking.clientId, actionUrl: '/dashboard/my-hires' },
        { ...message, userId: booking.providerId, actionUrl: '/dashboard/bookings' },
      ],
    });
    return true;
  });
}

// ---------------------------------------------------------------------------
// Job requests
// ---------------------------------------------------------------------------

export async function updateJob(
  clientId: string,
  jobRequestId: string,
  details: Pick<
    Prisma.JobRequestUncheckedCreateInput,
    'title' | 'description' | 'category' | 'budgetMin' | 'budgetMax' | 'location' | 'urgency'
  >
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const job = await lockOwnedJob(tx, clientId, jobRequestId);
    if (job.status !== 'OPEN' && job.status !== 'CLOSED') {
      throw new BookingRuleError('This job can no longer be edited.');
    }

    // Providers quoted for the job as it was written, so it cannot change while a quote can be accepted.
    const waiting = await tx.booking.count({ where: { jobRequestId: job.id, status: 'PROPOSAL_SENT' } });
    if (waiting > 0) {
      throw new BookingRuleError('Accept or decline the waiting proposals before editing this job.');
    }

    await tx.jobRequest.update({ where: { id: job.id }, data: details });
  });
}

export async function closeJob(clientId: string, jobRequestId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const job = await lockOwnedJob(tx, clientId, jobRequestId);
    if (job.status !== 'OPEN') throw new BookingRuleError('Only open jobs can be closed.');

    await tx.jobRequest.update({ where: { id: job.id }, data: { status: 'CLOSED' } });
    await declineOpenProposals(tx, job.id, `The client closed "${job.title}".`);
  });
}

export async function reopenJob(clientId: string, jobRequestId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const job = await lockOwnedJob(tx, clientId, jobRequestId);
    const holding = await tx.booking.count({
      where: { jobRequestId: job.id, status: { in: JOB_HOLDING_STATUSES } },
    });
    if (job.status !== 'CLOSED' || holding > 0) {
      throw new BookingRuleError('Only closed jobs without an active or completed booking can be reopened.');
    }

    await tx.jobRequest.update({ where: { id: job.id }, data: { status: 'OPEN' } });
  });
}

export async function deleteJob(clientId: string, jobRequestId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const job = await lockOwnedJob(tx, clientId, jobRequestId);
    const proposals = await tx.booking.count({ where: { jobRequestId: job.id } });
    if (proposals > 0) {
      throw new BookingRuleError('This job has received proposals, so it can be closed but not deleted.');
    }

    await tx.jobRequest.delete({ where: { id: job.id } });
  });
}
