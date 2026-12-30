import { isLocalMode } from './local-mode';

const LOCAL = /^\/api\/upload\/local\/[\w-]+\.(?:jpg|png|webp|gif)$/;

function blobPath(address: string): string | null {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' && url.hostname.endsWith('.public.blob.vercel-storage.com') ? url.pathname : null;
  } catch {
    return null;
  }
}

/** Uploaded here. Pictures from anywhere else would break the page they are shown on. */
export const isUpload = (address: string) => (isLocalMode ? LOCAL.test(address) : blobPath(address) !== null);

/** Where someone's own profile pictures go. The upload route lets nobody else write there. */
export const ownFolder = (userId: string) => `people/${userId}/`;

/** One of this person's own profile pictures, so it is theirs to use and to delete. */
export const isOwnPicture = (address: string, userId: string) => (isLocalMode ? LOCAL.test(address) : (blobPath(address)?.startsWith(`/${ownFolder(userId)}`) ?? false));
