import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteUserDataAction } from '../settings';

const { mockGetUser, mockUserFrom, mockAdminFrom } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUserFrom: vi.fn(),
  mockAdminFrom: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockUserFrom,
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

describe('deleteUserDataAction', () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockUserFrom.mockReset();
    mockAdminFrom.mockReset();
  });

  it('deletes all library, follow, watch, stack, and alert tables for the authenticated user', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } });
    const touchedTables: string[] = [];

    mockUserFrom.mockImplementation((table: string) => {
      touchedTables.push(table);
      return {
        delete: () => ({
          eq: async () => ({ error: null }),
        }),
        update: () => ({
          eq: async () => ({ error: null }),
        }),
      };
    });

    mockAdminFrom.mockImplementation((table: string) => {
      touchedTables.push(table);
      return {
        delete: () => ({
          eq: async () => ({ error: null }),
        }),
      };
    });

    const res = await deleteUserDataAction('DELETE');
    expect(res).toEqual({ ok: true });
    expect(touchedTables).toEqual(
      expect.arrayContaining([
        'library_entries',
        'release_follows',
        'entity_follows',
        'dub_watches',
        'user_sequel_watches',
        'user_series_overrides',
        'user_library_preferences',
        'alerts',
        'telegram_links',
        'profiles',
      ]),
    );
  });

  it('returns an error instead of ok when any table deletion fails', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } });

    mockUserFrom.mockImplementation((table: string) => ({
      delete: () => ({
        eq: async () =>
          table === 'dub_watches'
            ? { error: { message: 'dub_watches delete failed' } }
            : { error: null },
      }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
    }));

    mockAdminFrom.mockImplementation(() => ({
      delete: () => ({
        eq: async () => ({ error: null }),
      }),
    }));

    const res = await deleteUserDataAction('DELETE');
    expect(res).toEqual({ error: 'dub_watches delete failed' });
  });
});
