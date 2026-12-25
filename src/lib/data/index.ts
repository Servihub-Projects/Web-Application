import { applyPlacementMetadata } from '@/src/lib/marketplace/placements';
import type {
  BookingStatus,
  ClientJob,
  DisputedBooking,
  DashboardMetrics,
  Inbox,
  JobRequest,
  JobRequestFilters,
  JobRequestWithClient,
  Notification,
  NotificationType,
  PaginatedResult,
  ServiceCategory,
  ServiceFilters,
  ServiceWithProvider,
  UserRole,
  BookingWithDetails,
} from '@/src/lib/types';
import { addDays } from 'date-fns';
import { Prisma } from '@/generated/prisma';
import { ACTIVE_HIRE_STATUSES, AUTO_COMPLETE_DAYS, MAX_PROPOSALS_PER_JOB } from '../bookings';
import { prisma } from '../prisma';
import { fileUrl } from '../storage';
import { messageInclude, toMessage } from './messages';

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export async function getUsers() {
  return prisma.user.findMany({
    omit: { passwordHash: true },
  });
}

export async function getUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    omit: { passwordHash: true },
  });
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

const serviceInclude = {
  provider: {
    select: {
      id: true,
      name: true,
      avatar: true,
      rating: true,
      reviewCount: true,
      location: true,
      isVerified: true,
    },
  },
} satisfies Prisma.ServiceInclude;

function toServiceWithProvider(
  service: Prisma.ServiceGetPayload<{ include: typeof serviceInclude }>
): ServiceWithProvider {
  return {
    ...service,
    category: service.category as ServiceCategory,
    price: service.price.toNumber(),
    createdAt: service.createdAt.toISOString(),
    provider: {
      ...service.provider,
      avatar: fileUrl(service.provider.avatar),
      rating: service.provider.rating ?? undefined,
    },
  };
}

export async function getServices(filters?: ServiceFilters): Promise<PaginatedResult<ServiceWithProvider>> {
  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 12;

  const where: Prisma.ServiceWhereInput = {
    isActive: true,
    ...(filters?.category && { category: filters.category }),
    ...(filters?.minPrice !== undefined || filters?.maxPrice !== undefined
      ? {
        price: {
          ...(filters.minPrice !== undefined && { gte: filters.minPrice }),
          ...(filters.maxPrice !== undefined && { lte: filters.maxPrice }),
        },
      }
      : {}),
    ...((filters?.minRating !== undefined || filters?.location) && {
      provider: {
        ...(filters.minRating !== undefined && { rating: { gte: filters.minRating } }),
        ...(filters.location && { location: { contains: filters.location, mode: 'insensitive' } }),
      },
    }),
    ...(filters?.search && {
      OR: [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
        { category: { contains: filters.search, mode: 'insensitive' } },
        { tags: { hasSome: [filters.search] } },
        { provider: { name: { contains: filters.search, mode: 'insensitive' } } },
      ],
    }),
  };

  const [raw, total] = await Promise.all([
    prisma.service.findMany({
      where,
      include: serviceInclude,
      orderBy: [
        { provider: { rating: { sort: 'desc', nulls: 'last' } } },
        { provider: { reviewCount: 'desc' } },
        { createdAt: 'desc' },
      ],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.service.count({ where }),
  ]);

  return {
    items: applyPlacementMetadata(raw.map(toServiceWithProvider)),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getServiceById(serviceId: string): Promise<ServiceWithProvider | null> {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    include: serviceInclude,
  });
  return service && toServiceWithProvider(service);
}

/** Shown to other customers, so it must not include the booking description. */
export async function getProvidersLastJob(providerId: string): Promise<{
  serviceTitle: string;
  category: string;
  status: BookingStatus;
  dateIso: string;
} | null> {
  const booking = await prisma.booking.findFirst({
    where: {
      providerId,
      status: 'COMPLETED',
    },
    orderBy: [
      { completionDate: { sort: 'desc', nulls: 'last' } },
      { startDate: 'desc' },
    ],
    select: {
      status: true,
      completionDate: true,
      startDate: true,
      service: { select: { title: true, category: true } },
    },
  });

  if (!booking) return null;

  return {
    serviceTitle: booking.service.title,
    category: booking.service.category,
    status: booking.status as BookingStatus,
    dateIso: (booking.completionDate ?? booking.startDate).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

const bookingInclude = {
  service: { select: { id: true, title: true, category: true } },
  client: { select: { id: true, name: true, avatar: true } },
  provider: {
    select: {
      id: true,
      name: true,
      avatar: true,
      rating: true,
      reviewCount: true,
      yearsOfExperience: true,
      isVerified: true,
    },
  },
  jobRequest: { select: { title: true } },
  review: { select: { rating: true } },
} satisfies Prisma.BookingInclude;

/** Map a raw Prisma booking (with includes) to BookingWithDetails. */
function toBookingWithDetails(
  booking: Prisma.BookingGetPayload<{ include: typeof bookingInclude }>
): BookingWithDetails {
  return {
    ...booking,
    totalAmount: booking.totalAmount.toNumber(),
    platformFee: booking.platformFee.toNumber(),
    startDate: booking.startDate.toISOString(),
    completionDate: booking.completionDate?.toISOString(),
    cancelledAt: booking.cancelledAt?.toISOString(),
    cancelledReason: booking.cancelledReason ?? undefined,
    autoCompletesAt:
      booking.status === 'COMPLETED_PENDING_CONFIRMATION' && booking.completionRequestedAt
        ? addDays(booking.completionRequestedAt, AUTO_COMPLETE_DAYS).toISOString()
        : undefined,
    disputedAt: booking.disputedAt?.toISOString(),
    disputeReason: booking.disputeReason ?? undefined,
    createdAt: booking.createdAt.toISOString(),
    proposalMessage: booking.proposalMessage ?? undefined,
    jobRequestId: booking.jobRequestId ?? undefined,
    service: { ...booking.service, category: booking.service.category as ServiceCategory },
    client: { ...booking.client, avatar: fileUrl(booking.client.avatar) },
    provider: {
      ...booking.provider,
      avatar: fileUrl(booking.provider.avatar),
      rating: booking.provider.rating ?? undefined,
    },
    jobRequestTitle: booking.jobRequest?.title,
    reviewRating: booking.review?.rating,
  };
}

export async function getBookings(userId: string, role: UserRole): Promise<BookingWithDetails[]> {
  const bookings = await prisma.booking.findMany({
    where: role === 'CLIENT' ? { clientId: userId } : { providerId: userId },
    include: bookingInclude,
    orderBy: { createdAt: 'desc' },
  });
  return bookings.map(toBookingWithDetails);
}

/** Includes contact details, so only admin pages may call this. */
export async function getDisputes(): Promise<DisputedBooking[]> {
  const bookings = await prisma.booking.findMany({
    where: { status: 'DISPUTED' },
    include: {
      ...bookingInclude,
      client: { select: { ...bookingInclude.client.select, email: true } },
      provider: { select: { ...bookingInclude.provider.select, email: true } },
      jobRequest: { select: { title: true, description: true } },
      messages: { include: messageInclude, orderBy: { createdAt: 'desc' }, take: 100 },
    },
    orderBy: { disputedAt: 'asc' },
  });
  return bookings.map((booking) => ({
    ...toBookingWithDetails(booking),
    clientEmail: booking.client.email,
    providerEmail: booking.provider.email,
    requestedWork: booking.jobRequest?.description ?? booking.description,
    messages: booking.messages.reverse().map(toMessage),
  }));
}

export async function getBookingById(bookingId: string): Promise<BookingWithDetails | null> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });
  return booking ? toBookingWithDetails(booking) : null;
}

export async function getActiveBookingFor(
  clientId: string,
  serviceId: string
): Promise<BookingWithDetails | null> {
  const booking = await prisma.booking.findFirst({
    where: {
      clientId,
      serviceId,
      status: { in: [...ACTIVE_HIRE_STATUSES, 'PROPOSAL_SENT'] },
    },
    include: bookingInclude,
    orderBy: { createdAt: 'desc' },
  });
  return booking ? toBookingWithDetails(booking) : null;
}

// ---------------------------------------------------------------------------
// Dashboard Metrics
// ---------------------------------------------------------------------------

function netEarnings(sum: { totalAmount: Prisma.Decimal | null; platformFee: Prisma.Decimal | null }): number {
  return new Prisma.Decimal(sum.totalAmount ?? 0).minus(sum.platformFee ?? 0).toNumber();
}

export async function getDashboardMetrics(userId: string, role: UserRole): Promise<DashboardMetrics> {
  if (role === 'CLIENT') {
    const [totalBookings, activeBookings, completedAgg] = await Promise.all([
      prisma.booking.count({ where: { clientId: userId } }),
      prisma.booking.count({
        where: { clientId: userId, status: { in: ACTIVE_HIRE_STATUSES } },
      }),
      prisma.booking.aggregate({
        where: { clientId: userId, status: 'COMPLETED' },
        _count: { id: true },
        _sum: { totalAmount: true },
      }),
    ]);

    return {
      totalBookings,
      activeBookings,
      completedJobs: completedAgg._count.id,
      totalSpent: completedAgg._sum.totalAmount?.toNumber() ?? 0,
    };
  }

  // PROVIDER
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [totalBookings, activeBookings, cancelledJobs, completedAgg, monthlyAgg, provider] = await Promise.all([
    prisma.booking.count({ where: { providerId: userId } }),
    prisma.booking.count({
      where: { providerId: userId, status: { in: ACTIVE_HIRE_STATUSES } },
    }),
    // Ending accepted work requires a reason unless the client ends it, so this leaves out
    // withdrawn proposals and the client's own cancellations.
    prisma.booking.count({
      where: { providerId: userId, status: 'CANCELLED', cancelledReason: { not: null } },
    }),
    prisma.booking.aggregate({
      where: { providerId: userId, status: 'COMPLETED' },
      _count: { id: true },
      _sum: { totalAmount: true, platformFee: true },
    }),
    prisma.booking.aggregate({
      where: { providerId: userId, status: 'COMPLETED', completionDate: { gte: thirtyDaysAgo } },
      _sum: { totalAmount: true, platformFee: true },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { rating: true } }),
  ]);

  const completedJobs = completedAgg._count.id;
  const endedJobs = completedJobs + cancelledJobs;
  const completionRate = endedJobs > 0 ? Math.round((completedJobs / endedJobs) * 100) : undefined;

  return {
    totalBookings,
    activeBookings,
    totalEarned: netEarnings(completedAgg._sum),
    averageRating: provider?.rating ?? undefined,
    completionRate,
    completedJobs,
    monthlyEarnings: netEarnings(monthlyAgg._sum),
  };
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function getNotifications(
  userId: string,
  { page = 1, pageSize = 20 }: { page?: number; pageSize?: number } = {}
): Promise<Notification[]> {
  const rows = await prisma.notification.findMany({
    where: { userId, dismissedAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return rows.map((n) => ({
    ...n,
    type: n.type as NotificationType,
    createdAt: n.createdAt.toISOString(),
    actionUrl: n.actionUrl ?? undefined,
  }));
}

export async function countNotifications(userId: string): Promise<{ total: number; unread: number }> {
  const [total, unread] = await Promise.all([
    prisma.notification.count({ where: { userId, dismissedAt: null } }),
    prisma.notification.count({ where: { userId, dismissedAt: null, isRead: false } }),
  ]);
  return { total, unread };
}

export async function getInbox(userId: string): Promise<Inbox> {
  const [notifications, unreadMessages] = await Promise.all([
    getNotifications(userId),
    prisma.message.count({ where: { receiverId: userId, isRead: false, conversation: { clientId: { not: null } } } }),
  ]);
  return { notifications, unreadMessages };
}

// ---------------------------------------------------------------------------
// Job Requests
// ---------------------------------------------------------------------------

function toJobRequest(job: Prisma.JobRequestGetPayload<object>): JobRequest {
  return {
    ...job,
    category: job.category as ServiceCategory,
    budgetMin: job.budgetMin.toNumber(),
    budgetMax: job.budgetMax.toNumber(),
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

const jobForProviderInclude = (providerId: string) => ({
  client: { select: { id: true, name: true, avatar: true, isVerified: true, location: true } },
  bookings: { where: { providerId, initiatedBy: 'PROVIDER' }, select: { status: true } },
}) satisfies Prisma.JobRequestInclude;

function toJobRequestWithClient({
  client,
  bookings,
  ...job
}: Prisma.JobRequestGetPayload<{ include: ReturnType<typeof jobForProviderInclude> }>): JobRequestWithClient {
  return {
    ...toJobRequest(job),
    client: { ...client, avatar: fileUrl(client.avatar), location: client.location ?? undefined },
    hasOpenProposal: bookings.some(({ status }) => status === 'PROPOSAL_SENT'),
    proposalsLeft: Math.max(MAX_PROPOSALS_PER_JOB - bookings.length, 0),
  };
}

export async function getJobRequests(
  providerId: string,
  filters?: JobRequestFilters
): Promise<PaginatedResult<JobRequestWithClient>> {
  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 10;

  const where: Prisma.JobRequestWhereInput = {
    status: 'OPEN',
    ...(filters?.category && { category: filters.category }),
    ...(filters?.urgency && { urgency: filters.urgency }),
    ...(filters?.location && {
      location: { contains: filters.location, mode: 'insensitive' },
    }),
    ...(filters?.search && {
      OR: [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
        { category: { contains: filters.search, mode: 'insensitive' } },
        { client: { name: { contains: filters.search, mode: 'insensitive' } } },
      ],
    }),
  };

  const [paginated, total] = await Promise.all([
    prisma.jobRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: jobForProviderInclude(providerId),
    }),
    prisma.jobRequest.count({ where }),
  ]);

  return {
    items: paginated.map(toJobRequestWithClient),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

/** Open jobs are visible to every provider. Other jobs only to providers who proposed on them. */
export async function getJobForProvider(
  providerId: string,
  jobId: string
): Promise<{ job: JobRequestWithClient; proposals: BookingWithDetails[] } | null> {
  const job = await prisma.jobRequest.findFirst({
    where: { id: jobId, OR: [{ status: 'OPEN' }, { bookings: { some: { providerId } } }] },
    include: jobForProviderInclude(providerId),
  });
  if (!job) return null;

  const proposals = await prisma.booking.findMany({
    where: { jobRequestId: jobId, providerId },
    include: bookingInclude,
    orderBy: { createdAt: 'desc' },
  });
  return { job: toJobRequestWithClient(job), proposals: proposals.map(toBookingWithDetails) };
}

// ---------------------------------------------------------------------------
// Client Jobs
// ---------------------------------------------------------------------------

export async function getClientJobs(clientId: string): Promise<ClientJob[]> {
  const jobs = await prisma.jobRequest.findMany({
    where: { clientId },
    orderBy: { createdAt: 'desc' },
    include: { bookings: { select: { status: true } } },
  });

  return jobs.map(({ bookings, ...job }) => ({
    ...toJobRequest(job),
    proposalCount: bookings.length,
    openProposalCount: bookings.filter(({ status }) => status === 'PROPOSAL_SENT').length,
  }));
}

export async function getClientJob(
  clientId: string,
  jobId: string
): Promise<{ job: ClientJob; proposals: BookingWithDetails[] } | null> {
  const row = await prisma.jobRequest.findFirst({
    where: { id: jobId, clientId },
    include: { bookings: { include: bookingInclude, orderBy: { createdAt: 'desc' } } },
  });
  if (!row) return null;

  const { bookings, ...job } = row;
  return {
    job: {
      ...toJobRequest(job),
      proposalCount: bookings.length,
      openProposalCount: bookings.filter(({ status }) => status === 'PROPOSAL_SENT').length,
    },
    proposals: bookings.map(toBookingWithDetails),
  };
}
