'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { prisma } from '@/src/lib/prisma';

export type NotificationActionResult = { success: true } | { success: false; error: string };

const idSchema = z.string().min(1).max(100);

async function updateOwnNotifications(
  where: Prisma.NotificationWhereInput,
  data: Prisma.NotificationUpdateManyMutationInput
): Promise<NotificationActionResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please sign in to continue.' };

  try {
    await prisma.notification.updateMany({ where: { ...where, userId: user.id }, data });
  } catch (error) {
    console.error('Notification action error:', error);
    return { success: false, error: 'Something went wrong. Please try again.' };
  }

  revalidatePath('/dashboard', 'layout');
  return { success: true };
}

export async function markNotificationReadAction(id: string): Promise<NotificationActionResult> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { success: false, error: 'Notification not found.' };
  return updateOwnNotifications({ id: parsed.data }, { isRead: true });
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  return updateOwnNotifications({ isRead: false }, { isRead: true });
}

export async function dismissNotificationAction(id: string): Promise<NotificationActionResult> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { success: false, error: 'Notification not found.' };
  return updateOwnNotifications({ id: parsed.data }, { isRead: true, dismissedAt: new Date() });
}
