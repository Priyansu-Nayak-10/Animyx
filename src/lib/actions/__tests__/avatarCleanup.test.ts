import { describe, expect, it } from 'vitest';
import { extractOwnedAvatarStoragePath } from '@/lib/actions/avatarUtils';

describe('extractOwnedAvatarStoragePath', () => {
  const userId = 'user-123';
  const base = 'https://proj.supabase.co/storage/v1/object/public/avatars';

  it('extracts a valid uploaded avatar path inside the user folder', () => {
    expect(extractOwnedAvatarStoragePath(`${base}/${userId}/avatar-1700000.png`, userId)).toBe(
      `${userId}/avatar-1700000.png`,
    );
    expect(
      extractOwnedAvatarStoragePath(`${base}/${userId}/avatar-1700000.png?t=123`, userId),
    ).toBe(`${userId}/avatar-1700000.png`);
  });

  it('rejects another user folder, path traversal, presets, and null/external URLs', () => {
    expect(extractOwnedAvatarStoragePath(`${base}/other-user/avatar-1.png`, userId)).toBeNull();
    expect(
      extractOwnedAvatarStoragePath(`${base}/${userId}/../other-user/avatar-1.png`, userId),
    ).toBeNull();
    expect(extractOwnedAvatarStoragePath(`${base}/presets/gojo.png`, userId)).toBeNull();
    expect(extractOwnedAvatarStoragePath('https://example.com/avatar.png', userId)).toBeNull();
    expect(extractOwnedAvatarStoragePath(null, userId)).toBeNull();
  });
});
