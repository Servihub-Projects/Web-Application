import { BookingRuleError } from '@/src/lib/bookings';
import { prisma } from '@/src/lib/prisma';

export async function createReview(
  client: { id: string; name: string },
  { bookingId, rating, comment }: { bookingId: string; rating: number; comment?: string }
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findFirst({
      where: { id: bookingId, clientId: client.id },
      select: { id: true, status: true, providerId: true, description: true },
    });
    if (!booking) throw new BookingRuleError('Booking not found.');
    if (booking.status !== 'COMPLETED') {
      throw new BookingRuleError('You can review a provider once the work is complete.');
    }

    // Reviews of one provider run one at a time, so the average always includes every review.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${booking.providerId} FOR UPDATE`;
    if (await tx.review.findUnique({ where: { bookingId: booking.id }, select: { id: true } })) {
      throw new BookingRuleError('You have already reviewed this booking.');
    }

    await tx.review.create({
      data: {
        bookingId: booking.id,
        clientId: client.id,
        providerId: booking.providerId,
        rating,
        comment: comment || null,
      },
    });
    const { _avg, _count } = await tx.review.aggregate({
      where: { providerId: booking.providerId },
      _avg: { rating: true },
      _count: true,
    });
    await tx.user.update({
      where: { id: booking.providerId },
      data: { rating: _avg.rating, reviewCount: _count },
    });
    await tx.notification.create({
      data: {
        userId: booking.providerId,
        type: 'JOB_REVIEW',
        title: 'New review',
        body: `${client.name} gave you ${rating} star${rating === 1 ? '' : 's'} for "${booking.description}".`,
        actionUrl: `/providers/${booking.providerId}#reviews`,
      },
    });
  });
}
