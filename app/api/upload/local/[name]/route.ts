import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { isLocalMode, LOCAL_DIR } from '@/lib/local-mode';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }): Promise<NextResponse> {
  const { name } = await params;
  // Exactly the names our own upload route produces, so nothing else on disk can be reached.
  const extension = name.match(/^[0-9a-f-]{36}(?:-tall)?\.(jpg|png|webp|gif)$/)?.[1];
  if (!isLocalMode || !extension) return new NextResponse(null, { status: 404 });

  try {
    const file = await readFile(path.join(process.cwd(), LOCAL_DIR, 'photos', name));
    return new NextResponse(new Uint8Array(file), {
      headers: { 'Content-Type': TYPES[extension], 'Cache-Control': 'private, max-age=31536000, immutable' },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
