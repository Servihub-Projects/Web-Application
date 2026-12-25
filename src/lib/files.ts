import { randomUUID } from 'crypto';
import type { FilePurpose, Prisma } from '@/generated/prisma';
import { prisma } from '@/src/lib/prisma';
import { deleteObject, fileUrl, putObject, type Visibility } from '@/src/lib/storage';

const UNUSED_FILE_LIFETIME_MS = 24 * 60 * 60 * 1000;

const unusedFileCutoff = () => new Date(Date.now() - UNUSED_FILE_LIFETIME_MS);

const visibilityOf = (purpose: FilePurpose): Visibility => (purpose === 'MESSAGE' ? 'private' : 'public');

export type FileKind = 'jpeg' | 'pdf';

const FILE_KINDS: Record<FileKind, { signature: number[]; contentType: string; extension: string }> = {
  jpeg: { signature: [0xff, 0xd8, 0xff], contentType: 'image/jpeg', extension: 'jpg' },
  pdf: { signature: [0x25, 0x50, 0x44, 0x46, 0x2d], contentType: 'application/pdf', extension: 'pdf' },
};

/** Goes by the file's contents, because its name and declared type can be faked. */
export function detectFileKind(data: Uint8Array): FileKind | null {
  const kinds = Object.keys(FILE_KINDS) as FileKind[];
  return kinds.find((kind) => FILE_KINDS[kind].signature.every((byte, index) => data[index] === byte)) ?? null;
}

export async function storeFile(
  ownerId: string,
  purpose: FilePurpose,
  kind: FileKind,
  data: Uint8Array<ArrayBuffer>
): Promise<{ id: string; url: string | undefined }> {
  const { contentType, extension } = FILE_KINDS[kind];
  const visibility = visibilityOf(purpose);
  const storageKey = `${purpose.toLowerCase()}/${randomUUID()}.${extension}`;

  // Recorded before uploading so that a failed upload can still be found and cleaned up.
  const file = await prisma.storedFile.create({
    data: { ownerId, purpose, storageKey, contentType, byteSize: data.byteLength },
  });
  await putObject(storageKey, data, contentType, visibility);
  await prisma.storedFile.update({ where: { id: file.id }, data: { status: 'READY' } });

  return { id: file.id, url: visibility === 'public' ? fileUrl(storageKey) : undefined };
}

/** Matches uploads that may still be attached. Older ones are excluded because cleanup may be deleting them. */
export function attachableFiles(ownerId: string, purpose: FilePurpose): Prisma.StoredFileWhereInput {
  return {
    ownerId,
    purpose,
    status: 'READY',
    portfolioImage: null,
    messageId: null,
    createdAt: { gt: unusedFileCutoff() },
  };
}

/** Deletes the given files, or every abandoned upload when none are given. Files in use are always kept. */
export async function deleteUnusedFiles(ownerId: string, files?: Prisma.StoredFileWhereInput): Promise<void> {
  try {
    const owner = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { avatar: true } });
    const unused = await prisma.storedFile.findMany({
      where: {
        AND: [
          { ownerId, portfolioImage: null, messageId: null },
          owner.avatar ? { storageKey: { not: owner.avatar } } : {},
          files ?? { createdAt: { lt: unusedFileCutoff() } },
        ],
      },
      take: 50,
    });
    for (const file of unused) {
      await deleteObject(file.storageKey, visibilityOf(file.purpose));
      await prisma.storedFile.delete({ where: { id: file.id } });
    }
  } catch (error) {
    // The records remain, so the owner's next upload retries this.
    console.error('File cleanup error:', error);
  }
}
