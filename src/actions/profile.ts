'use server';

import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { updateSession } from '@/src/lib/auth/session';
import { attachableFiles, deleteUnusedFiles } from '@/src/lib/files';
import { prisma } from '@/src/lib/prisma';
import { BIO_MAX_LENGTH } from '@/src/lib/provider-details';
import { isRateLimited, RATE_LIMIT_MESSAGE } from '@/src/lib/rate-limit';

export type ProfileActionResult = { error: string } | { success: true };

const profileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.').max(60),
  // email: z.string().email('Enter a valid email address.'),
  location: z.string().optional(),
  preferredCurrency: z.enum(['NGN', 'USD', 'GBP', 'EUR', 'GHS']).default('NGN'),
  bio: z.string().max(BIO_MAX_LENGTH, `Bio must be ${BIO_MAX_LENGTH} characters or fewer.`).optional(),
});

export async function updateProfileAction(formData: FormData): Promise<ProfileActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Not authenticated.' };

  const parsed = profileSchema.safeParse({
    name: formData.get('name'),
    // email: formData.get('email'),
    location: formData.get('location') || undefined,
    preferredCurrency: formData.get('preferredCurrency') ?? 'NGN',
    bio: formData.get('bio') || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input.' };
  }

  const { name, location, preferredCurrency, bio } = parsed.data;

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { name, location: location ?? null, preferredCurrency, bio: bio ?? null },
    });
  } catch {
    return { error: 'We could not save your profile. Please try again.' };
  }

  revalidatePath('/dashboard', 'layout');
  return { success: true };
}

/** Pass null to remove the current photo. */
export async function updateAvatarAction(fileId: string | null): Promise<ProfileActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Not authenticated.' };

  const parsed = z.string().min(1).max(100).nullable().safeParse(fileId);
  if (!parsed.success) return { error: 'Choose a photo to upload.' };

  try {
    const file = parsed.data
      ? await prisma.storedFile.findFirst({
          where: { id: parsed.data, ...attachableFiles(user.id, 'AVATAR') },
          select: { storageKey: true },
        })
      : null;
    if (parsed.data && !file) return { error: 'This photo is no longer available. Please upload it again.' };

    await prisma.user.update({ where: { id: user.id }, data: { avatar: file?.storageKey ?? null } });
  } catch {
    return { error: 'We could not save your photo. Please try again.' };
  }

  after(() => deleteUnusedFiles(user.id, { purpose: 'AVATAR' }));
  revalidatePath('/dashboard', 'layout');
  return { success: true };
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export async function changePasswordAction(formData: FormData): Promise<ProfileActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Not authenticated.' };

  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get('currentPassword'),
    newPassword: formData.get('newPassword'),
    confirmPassword: formData.get('confirmPassword'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input.' };
  }

  try {
    if (await isRateLimited('change-password', user.id, 10, 15)) return { error: RATE_LIMIT_MESSAGE };

    const account = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!account) return { error: 'User not found.' };

    const valid = await bcrypt.compare(parsed.data.currentPassword, account.passwordHash);
    if (!valid) return { error: 'Incorrect current password.' };

    const { sessionVersion } = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(parsed.data.newPassword, 12),
        sessionVersion: { increment: 1 },
      },
      select: { sessionVersion: true },
    });
    await updateSession({ sessionVersion });
  } catch {
    return { error: 'We could not update your password. Please try again.' };
  }

  return { success: true };
}
