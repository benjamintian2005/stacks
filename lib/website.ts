/** "mysite.com" becomes "https://mysite.com/". Null when it isn't a web address. */
export function toWebsite(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/]+:\d/.test(text) ? text : `https://${text}`);
    const isWeb = url.protocol === 'https:' || url.protocol === 'http:';
    return isWeb && /^[^.]+(\.[^.]+)+$/.test(url.hostname) && !url.username ? url.href : null;
  } catch {
    return null;
  }
}

/** How it reads on a profile: "mysite.com/me". */
export const websiteLabel = (url: string) => url.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '');
