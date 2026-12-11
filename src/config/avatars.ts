/** Maps legacy `/avatars/avatar-N.png` values to `/avatars/avatar-N.svg`. */
export function normalizeAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const legacyMatch = /^\/avatars\/(avatar-[1-8])\.png$/i.exec(trimmed);
  if (legacyMatch) {
    return `/avatars/${legacyMatch[1].toLowerCase()}.svg`;
  }
  return trimmed;
}
