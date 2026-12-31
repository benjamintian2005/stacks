import { upload } from '@vercel/blob/client';

/** Browser only: opening, shrinking and uploading photos. */

export const CANT_OPEN = "That didn't open as a photo. Try a JPEG or PNG.";

/** Opens any picture this browser can show, the right way up. On an iPhone that includes HEIC. */
export async function openPicture(file: Blob): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(image.src);
    throw new Error(CANT_OPEN);
  }
  return image;
}

type Rect = { left: number; top: number; width: number; height: number };

/** Part of a picture as a JPEG of at most `width` pixels wide. */
export async function drawJpeg(image: HTMLImageElement, part: Rect, width: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(Math.min(width, part.width));
  canvas.height = Math.max(1, Math.round((canvas.width * part.height) / part.width));
  const context = canvas.getContext('2d');
  if (!context) throw new Error(CANT_OPEN);
  // JPEG has no transparency, and black behind a logo looks broken.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, part.left, part.top, part.width, part.height, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(CANT_OPEN))), 'image/jpeg', 0.86));
}

const LONGEST_SIDE = 2048;

/** Phone photos are far bigger than any screen shows them, and slow to send. GIFs would stop moving. */
export async function shrinkPhoto(file: File): Promise<{ picture: Blob; isTall: boolean }> {
  const image = await openPicture(file);
  try {
    const { naturalWidth: width, naturalHeight: height } = image;
    const picture = file.type === 'image/gif' ? file : await drawJpeg(image, { left: 0, top: 0, width, height }, Math.round(width * Math.min(1, LONGEST_SIDE / Math.max(width, height))));
    return { picture, isTall: height > width };
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

/** Returns the address of the uploaded picture. */
export async function uploadPicture(picture: Blob, name: string): Promise<string> {
  if (process.env.NEXT_PUBLIC_STACKS_LOCAL !== '1') {
    return (await upload(name, picture, { access: 'public', contentType: picture.type, handleUploadUrl: '/api/upload' })).url;
  }
  const body = new FormData();
  body.set('file', new File([picture], name, { type: picture.type }));
  const response = await fetch('/api/upload/local', { method: 'POST', body });
  const result = (await response.json()) as { url?: string; error?: string };
  if (!result.url) throw new Error(result.error ?? 'Upload failed');
  return result.url;
}
