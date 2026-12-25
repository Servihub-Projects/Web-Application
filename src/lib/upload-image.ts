import type { UploadedImage } from '@/src/lib/types';

type UploadPurpose = 'AVATAR' | 'PORTFOLIO' | 'MESSAGE';

const MAX_EDGE: Record<UploadPurpose, number> = { AVATAR: 400, PORTFOLIO: 1600, MESSAGE: 1600 };
const MAX_FILE_BYTES = 4 * 1024 * 1024;

/** Shrinks the photo before uploading. Redrawing it also removes hidden details such as its GPS location. */
async function toJpeg(file: File, maxEdge: number, square: boolean): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This photo could not be opened. Try a JPG or PNG.');
  });

  const cropWidth = square ? Math.min(bitmap.width, bitmap.height) : bitmap.width;
  const cropHeight = square ? cropWidth : bitmap.height;
  const scale = Math.min(1, maxEdge / Math.max(cropWidth, cropHeight));

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cropWidth * scale));
  canvas.height = Math.max(1, Math.round(cropHeight * scale));

  const context = canvas.getContext('2d');
  if (!context) throw new Error('This photo could not be processed.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    bitmap,
    (bitmap.width - cropWidth) / 2,
    (bitmap.height - cropHeight) / 2,
    cropWidth,
    cropHeight,
    0,
    0,
    canvas.width,
    canvas.height
  );
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('This photo could not be processed.');
  return blob;
}

async function upload<T>(blob: Blob, purpose: UploadPurpose): Promise<T> {
  if (blob.size > MAX_FILE_BYTES) throw new Error('This file is too large. The limit is 4 MB.');

  const form = new FormData();
  form.append('purpose', purpose);
  form.append('file', blob, 'upload');

  const response = await fetch('/api/uploads', { method: 'POST', body: form }).catch(() => null);
  const result = await response?.json().catch(() => null);
  if (!response?.ok || !result) {
    throw new Error(result?.error ?? 'We could not upload your file. Please try again.');
  }
  return result as T;
}

/** Rejects with a message that is safe to show to users. */
export async function uploadImage(file: File, purpose: 'AVATAR' | 'PORTFOLIO'): Promise<UploadedImage> {
  return upload<UploadedImage>(await toJpeg(file, MAX_EDGE[purpose], purpose === 'AVATAR'), purpose);
}

/** Uploads a photo or PDF for a message. Rejects with a message that is safe to show to users. */
export async function uploadMessageFile(file: File): Promise<{ id: string; name: string }> {
  const isPdf = file.type === 'application/pdf';
  const { id } = await upload<{ id: string }>(isPdf ? file : await toJpeg(file, MAX_EDGE.MESSAGE, false), 'MESSAGE');
  const baseName = file.name.replace(/\.[^.]*$/, '').slice(0, 150) || 'attachment';
  return { id, name: `${baseName}.${isPdf ? 'pdf' : 'jpg'}` };
}
