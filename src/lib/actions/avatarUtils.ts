export function extractOwnedAvatarStoragePath(
  avatarUrl: string | null | undefined,
  userId: string,
): string | null {
  if (!avatarUrl || !userId) return null;
  const marker = '/storage/v1/object/public/avatars/';
  const idx = avatarUrl.indexOf(marker);
  if (idx === -1) return null;

  let path = avatarUrl.slice(idx + marker.length).split('?')[0].split('#')[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    return null;
  }

  const expectedPrefix = `${userId}/`;
  if (!path.startsWith(expectedPrefix)) return null;
  const rest = path.slice(expectedPrefix.length);
  if (!rest || rest.includes('/') || rest.includes('\\') || rest.includes('..')) {
    return null;
  }
  return path;
}
