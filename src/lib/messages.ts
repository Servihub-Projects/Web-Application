import type { Prisma, UserRole } from '@/generated/prisma';
import { attachableFiles } from '@/src/lib/files';
import { prisma } from '@/src/lib/prisma';

/** The message is safe to show to users. */
export class MessageError extends Error {}

export const CANNOT_MESSAGE = 'You cannot message this person.';

interface Sender {
  id: string;
  name: string;
  role: UserRole;
}

export interface OutgoingMessage {
  recipientId: string;
  content: string;
  /** Labels the message as about this booking, which lets an admin read it if the booking is disputed. */
  bookingId?: string;
  file?: { id: string; name: string };
}

const messageNotificationKey = (conversationId: string, userId: string) => `message:${conversationId}:${userId}`;

/**
 * Finds the person this user may message, or null. Clients can contact any listed provider. Providers can only
 * start with clients they have sent a proposal to or have a booking with. Either side can reply once a
 * conversation exists.
 */
export async function findChatPartner(
  user: Pick<Sender, 'id' | 'role'>,
  partnerId: string,
  db: Prisma.TransactionClient = prisma
) {
  const partner = await db.user.findUnique({
    where: { id: partnerId },
    select: { id: true, name: true, avatar: true, role: true, providerDetailsCompleted: true },
  });
  if (!partner) return null;

  const isClient = user.role === 'CLIENT' && partner.role === 'PROVIDER';
  const isProvider = user.role === 'PROVIDER' && partner.role === 'CLIENT';
  if (!isClient && !isProvider) return null;

  const pair = isClient
    ? { clientId: user.id, providerId: partner.id }
    : { clientId: partner.id, providerId: user.id };
  const conversation = await db.conversation.findUnique({
    where: { clientId_providerId: pair },
    select: { id: true },
  });
  if (!conversation) {
    const canStart = isClient ? partner.providerDetailsCompleted : (await db.booking.count({ where: pair })) > 0;
    if (!canStart) return null;
  }
  return { partner, pair, conversationId: conversation?.id ?? null };
}

export async function sendMessage(
  sender: Sender,
  { recipientId, content, bookingId, file }: OutgoingMessage
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const chat = await findChatPartner(sender, recipientId, tx);
    if (!chat) throw new MessageError(CANNOT_MESSAGE);
    const { pair } = chat;

    if (bookingId && !(await tx.booking.findFirst({ where: { id: bookingId, ...pair }, select: { id: true } }))) {
      throw new MessageError('Booking not found.');
    }

    const stored = file
      ? await tx.storedFile.findFirst({ where: { id: file.id, ...attachableFiles(sender.id, 'MESSAGE') } })
      : null;
    if (file && !stored) throw new MessageError('This file is no longer available. Please attach it again.');
    const isImage = stored?.contentType.startsWith('image/');

    const now = new Date();
    const latest = {
      lastMessage: content.slice(0, 200) || (isImage ? 'Sent a photo' : 'Sent a file'),
      lastMessageAt: now,
    };
    const conversation = await tx.conversation.upsert({
      where: { clientId_providerId: pair },
      create: { ...pair, ...latest, participants: [pair.clientId, pair.providerId], unreadCount: {} },
      update: latest,
    });

    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        bookingId,
        senderId: sender.id,
        receiverId: recipientId,
        content,
        type: !stored ? 'TEXT' : isImage ? 'IMAGE' : 'FILE',
        attachment: file && { name: file.name },
        createdAt: now,
      },
    });
    if (stored) {
      const claimed = await tx.storedFile.updateMany({
        where: { id: stored.id, messageId: null },
        data: { messageId: message.id },
      });
      if (claimed.count !== 1) throw new MessageError('This file was already sent.');
    }

    // One notification per conversation, renewed by each message, so a busy chat does not flood the list.
    const notification = {
      title: 'New message',
      body: `${sender.name} sent you a message.`,
      actionUrl: `/dashboard/messages?with=${sender.id}`,
      isRead: false,
      dismissedAt: null,
      createdAt: now,
    };
    const dedupeKey = messageNotificationKey(conversation.id, recipientId);
    await tx.notification.upsert({
      where: { dedupeKey },
      create: { ...notification, userId: recipientId, type: 'NEW_MESSAGE', dedupeKey },
      update: notification,
    });
  });
}

export async function markConversationRead(userId: string, conversationId: string): Promise<void> {
  await prisma.$transaction([
    prisma.message.updateMany({
      where: { conversationId, receiverId: userId, isRead: false },
      data: { isRead: true },
    }),
    prisma.notification.updateMany({
      where: { userId, dedupeKey: messageNotificationKey(conversationId, userId), isRead: false },
      data: { isRead: true },
    }),
  ]);
}
