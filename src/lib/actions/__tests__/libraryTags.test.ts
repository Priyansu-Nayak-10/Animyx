import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGetUser, mockFrom } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  }),
}));

import { updateLibraryTagsBatchAction } from '../library';

describe('updateLibraryTagsBatchAction (stack & single-entry tagging)', () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockFrom.mockReset();
  });

  it('rejects unauthenticated requests without touching the database', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await updateLibraryTagsBatchAction([1, 2], { type: 'add', tag: 'Favourite' });
    expect(res).toEqual({ error: 'Not authenticated' });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('adds and removes a tag across every owned entry in a series stack', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const updates: Array<{ id: number; tags: string[] }> = [];

    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          in: async () => ({
            data: [
              { anilist_id: 10, tags: ['Comfort'] },
              { anilist_id: 20, tags: ['comfort', 'Peak'] },
            ],
            error: null,
          }),
        }),
      }),
      update: (patch: { tags: string[] }) => ({
        eq: () => ({
          eq: async (_col: string, id: number) => {
            updates.push({ id, tags: patch.tags });
            return { error: null };
          },
        }),
      }),
    }));

    const addRes = await updateLibraryTagsBatchAction([10, 20], { type: 'add', tag: '  Rewatch ' });
    expect(addRes.error).toBeUndefined();
    expect(addRes.tagsById).toEqual({
      10: ['Comfort', 'Rewatch'],
      20: ['comfort', 'Peak', 'Rewatch'],
    });
    expect(updates).toEqual([
      { id: 10, tags: ['Comfort', 'Rewatch'] },
      { id: 20, tags: ['comfort', 'Peak', 'Rewatch'] },
    ]);

    updates.length = 0;
    const rmRes = await updateLibraryTagsBatchAction([10, 20], { type: 'remove', tag: 'COMFORT' });
    expect(rmRes.tagsById).toEqual({
      10: [],
      20: ['Peak'],
    });
  });

  it('preserves existing long tags and returns partial DB state on batch failure', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const legacyLongTag = 'LegacyVeryLongTagNameBeyond24Chars';

    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          in: async () => ({
            data: [
              { anilist_id: 10, tags: [legacyLongTag] },
              { anilist_id: 20, tags: ['Other'] },
            ],
            error: null,
          }),
        }),
      }),
      update: () => ({
        eq: () => ({
          eq: async (_col: string, id: number) => {
            if (id === 20) return { error: { message: 'DB write failed' } };
            return { error: null };
          },
        }),
      }),
    }));

    const res = await updateLibraryTagsBatchAction([10, 20], { type: 'add', tag: 'NewTag' });
    expect(res.error).toBe('DB write failed');
    expect(res.updatedIds).toEqual([10]);
    expect(res.tagsById).toEqual({
      10: [legacyLongTag, 'NewTag'],
      20: ['Other'],
    });
  });
});
