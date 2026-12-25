'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { CANNOT_MESSAGE, findChatPartner, markConversationRead, MessageError, sendMessage } from '@/src/lib/messages';
import { isRateLimited } from '@/src/lib/rate-limit';

export type MessageActionResult = { success: true } | { success: false; error: string };

const idSchema = z.string().min(1).max(100);

const messageSchema = z
  .object({
    recipientId: idSchema,
    content: z.string().trim().max(2000, 'Keep your message under 2000 characters.'),
    bookingId: idSchema.optional(),
    file: z.object({ id: idSchema, name: z.string().trim().min(1).max(200) }).optional(),
  })
  .refine(({ content, file }) => content || file, 'Write a message or attach a file.');

export async function sendMessageAction(input: z.input<typeof messageSchema>): Promise<MessageActionResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please sign in to continue.' };
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid message.' };

  try {
    if (await isRateLimited('message', user.id, 30, 1)) {
      return { success: false, error: 'You are sending messages too quickly. Please wait a minute.' };
    }
    const chat = await findChatPartner(user, parsed.data.recipientId);
    if (!chat) return { success: false, error: CANNOT_MESSAGE };
    if (!chat.conversationId && (await isRateLimited('conversation', user.id, 20, 60))) {
      return { success: false, error: 'You have started many new chats. Please try again in an hour.' };
    }
    await sendMessage(user, parsed.data);
  } catch (error) {
    if (error instanceof MessageError) return { success: false, error: error.message };
    console.error('Send message error:', error);
    return { success: false, error: 'Your message was not sent. Please try again.' };
  }

  revalidatePath('/dashboard', 'layout');
  return { success: true };
}

export async function markConversationReadAction(conversationId: string): Promise<void> {
  const user = await getCurrentUser();
  const id = idSchema.safeParse(conversationId);
  if (user && id.success) await markConversationRead(user.id, id.data);
}
