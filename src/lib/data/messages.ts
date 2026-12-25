import { Prisma, type UserRole } from '@/generated/prisma';
import { ACTIVE_HIRE_STATUSES } from '../bookings';
import { findChatPartner } from '../messages';
import { prisma } from '../prisma';
import { fileUrl } from '../storage';
import type { Chat, ConversationSummary, Message, MessagePage } from '../types';

const MESSAGES_PER_PAGE = 50;

const memberOf = (userId: string) =>
  ({ OR: [{ clientId: userId }, { providerId: userId }] }) satisfies Prisma.ConversationWhereInput;

export const messageInclude = {
  file: { select: { id: true, contentType: true, byteSize: true } },
  booking: { select: { service: { select: { title: true } }, jobRequest: { select: { title: true } } } },
} satisfies Prisma.MessageInclude;

const attachmentName = (attachment: Prisma.JsonValue) =>
  (attachment as { name?: string } | null)?.name ?? 'Attachment';

export function toMessage(message: Prisma.MessageGetPayload<{ include: typeof messageInclude }>): Message {
  const { file, booking } = message;
  return {
    id: message.id,
    senderId: message.senderId,
    content: message.content,
    isRead: message.isRead,
    createdAt: message.createdAt.toISOString(),
    bookingTitle: booking ? (booking.jobRequest?.title ?? booking.service.title) : undefined,
    attachment: file
      ? {
          name: attachmentName(message.attachment),
          mimeType: file.contentType,
          size: file.byteSize,
          url: `/api/files/${file.id}`,
        }
      : undefined,
  };
}

export async function getConversations(userId: string): Promise<ConversationSummary[]> {
  const partner = { select: { id: true, name: true, avatar: true, role: true } };
  const conversations = await prisma.conversation.findMany({
    where: memberOf(userId),
    include: {
      client: partner,
      provider: partner,
      _count: { select: { messages: { where: { receiverId: userId, isRead: false } } } },
    },
    orderBy: { lastMessageAt: 'desc' },
    take: 100,
  });

  return conversations.flatMap(({ client, provider, _count, ...conversation }) => {
    const otherUser = client?.id === userId ? provider : client;
    if (!otherUser) return [];
    return {
      id: conversation.id,
      otherUser: { ...otherUser, avatar: fileUrl(otherUser.avatar) },
      lastMessage: conversation.lastMessage,
      lastMessageAt: conversation.lastMessageAt.toISOString(),
      unreadCount: _count.messages,
    };
  });
}

/** Returns the newest messages, oldest first, or null if the user is not in this conversation. */
export async function getMessages(
  userId: string,
  conversationId: string,
  before?: string
): Promise<MessagePage | null> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, ...memberOf(userId) },
    select: { id: true },
  });
  if (!conversation) return null;

  const rows = await prisma.message.findMany({
    where: { conversationId },
    include: messageInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    ...(before && { cursor: { id: before }, skip: 1 }),
    take: MESSAGES_PER_PAGE + 1,
  });
  return {
    messages: rows.slice(0, MESSAGES_PER_PAGE).reverse().map(toMessage),
    hasMore: rows.length > MESSAGES_PER_PAGE,
  };
}

export async function getChat(
  user: { id: string; role: UserRole },
  partnerId: string,
  bookingId?: string
): Promise<Chat | null> {
  const chat = await findChatPartner(user, partnerId);
  if (!chat) return null;

  const { partner, pair, conversationId } = chat;
  const [page, bookings] = await Promise.all([
    conversationId ? getMessages(user.id, conversationId) : null,
    prisma.booking.findMany({
      where: { ...pair, status: { notIn: ['DECLINED', 'CANCELLED'] } },
      select: { id: true, status: true, service: { select: { title: true } }, jobRequest: { select: { title: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);
  const about =
    bookings.find((booking) => booking.id === bookingId) ??
    bookings.find((booking) => ACTIVE_HIRE_STATUSES.includes(booking.status));

  return {
    conversationId,
    otherUser: { id: partner.id, name: partner.name, avatar: fileUrl(partner.avatar), role: partner.role },
    bookings: bookings.map(({ id, service, jobRequest }) => ({ id, title: jobRequest?.title ?? service.title })),
    bookingId: about?.id ?? null,
    messages: page?.messages ?? [],
    hasMore: page?.hasMore ?? false,
  };
}

/** Attachments open only for the two people in the chat, or for an admin while the booking they concern is disputed. */
export async function getMessageFile(user: { id: string; role: UserRole }, fileId: string) {
  const file = await prisma.storedFile.findFirst({
    where: {
      id: fileId,
      purpose: 'MESSAGE',
      status: 'READY',
      message:
        user.role === 'ADMIN' ? { booking: { status: 'DISPUTED' } } : { conversation: memberOf(user.id) },
    },
    select: { storageKey: true, contentType: true, message: { select: { attachment: true } } },
  });
  return (
    file && {
      storageKey: file.storageKey,
      contentType: file.contentType,
      name: attachmentName(file.message?.attachment ?? null),
    }
  );
}
