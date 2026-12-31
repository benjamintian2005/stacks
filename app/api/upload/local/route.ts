import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { isLocalMode, LOCAL_DIR } from '@/lib/local-mode';
import { isTallPhoto } from '@/lib/photo';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const MAX_BYTES = 15 * 1024 * 1024;

/** Local mode's stand-in for Vercel Blob: writes the photo to .local/photos. */
export async function POST(request: Request): Promise<NextResponse> {
  if (!isLocalMode) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const file = (await request.formData()).get('file');
  const extension = file instanceof File ? EXTENSIONS[file.type] : undefined;
  if (!(file instanceof File) || !extension) {
    return NextResponse.json({ error: 'Use a JPEG, PNG, WebP or GIF' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Photos can be up to 15 MB' }, { status: 400 });

  const name = `${randomUUID()}${isTallPhoto(file.name) ? '-tall' : ''}.${extension}`;
  const directory = path.join(process.cwd(), LOCAL_DIR, 'photos');
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ url: `/api/upload/local/${name}` });
}
