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

  it('resets notification, quiet-hours, and digest settings on profiles to defaults', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } });
    let profilePatch: Record<string, unknown> | null = null;

    mockUserFrom.mockImplementation((table: string) => ({
      delete: () => ({
        eq: async () => ({ error: null }),
      }),
      update: (patch: Record<string, unknown>) => {
        if (table === 'profiles') profilePatch = patch;
        return {
          eq: async () => ({ error: null }),
        };
      },
    }));

    mockAdminFrom.mockImplementation(() => ({
      delete: () => ({
        eq: async () => ({ error: null }),
      }),
    }));

    const res = await deleteUserDataAction('DELETE');
    expect(res).toEqual({ ok: true });
    expect(profilePatch).toMatchObject({
      last_import_result: null,
      notify_new_episode: true,
      notify_final_episode: true,
      notify_sequel: true,
      notify_dub: true,
      quiet_start_hour: null,
      quiet_end_hour: null,
      digest_frequency: 'off',
      last_digest_sent_at: null,
      last_ptw_reminder_at: null,
    });
  });
});
