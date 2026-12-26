import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGetUser, mockUpdateUser, mockUserFrom, mockAdminFrom, mockAdminUpdateUserById } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockUserFrom: vi.fn(),
  mockAdminFrom: vi.fn(),
  mockAdminUpdateUserById: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
    },
    from: mockUserFrom,
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        updateUserById: mockAdminUpdateUserById,
      },
    },
    from: mockAdminFrom,
  }),
}));

import { updateProfileAction } from '../profile';
import { deleteUserAccountAction, getSettingsInitialDataAction } from '../settings';
import { createTelegramLinkAction } from '../alerts';

describe('privacy & admin UX fixes', () => {
  beforeEach(() => {
    process.env.ADMIN_USER_IDS = 'admin-1';
    process.env.TELEGRAM_DEV_BOT_USERNAME = 'Animyx_Dev_bot';
    process.env.TELEGRAM_PROD_BOT_USERNAME = 'AnimyxBot';
    mockGetUser.mockReset();
    mockUpdateUser.mockReset();
    mockUserFrom.mockReset();
    mockAdminFrom.mockReset();
    mockAdminUpdateUserById.mockReset();
  });

  it('syncs Supabase Auth display name metadata on every username change', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    mockUpdateUser.mockResolvedValue({ data: {}, error: null });
    mockUserFrom.mockImplementation(() => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { avatar_url: null } }) }) }),
      upsert: async () => ({ error: null }),
    }));

    const res = await updateProfileAction({ username: 'Admin_07', avatarUrl: null });
    expect(res).toEqual({ username: 'Admin_07', avatarUrl: null });
    expect(mockUpdateUser).toHaveBeenCalledWith({
      data: {
        username: 'Admin_07',
        name: 'Admin_07',
        full_name: 'Admin_07',
        display_name: 'Admin_07',
      },
    });
  });

  it('omits chat_id from getSettingsInitialDataAction and returns connected boolean', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-2', email: 'u@example.com' } } });
    mockUserFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  username: 'User_01',
                  notify_new_episode: true,
                  notify_final_episode: true,
                  notify_sequel: true,
                  notify_dub: true,
                  notify_ptw_monthly: true,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { linked_at: '2026-12-26T00:00:00Z', send_enabled: true, bot_env: 'prod' },
            }),
          }),
        }),
      };
    });

    const res = await getSettingsInitialDataAction();
    expect(res.data?.telegram).toEqual({
      connected: true,
      linked_at: '2026-12-26T00:00:00Z',
      send_enabled: true,
      bot_env: 'prod',
    });
    expect(res.data?.telegram).not.toHaveProperty('chat_id');
  });

  it('sets admin user-facing alerts OFF once on first Telegram link and preserves later manual choices', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'admin-1' } } });
    const profileUpserts: Array<Record<string, unknown>> = [];
    let defaultsApplied = false;

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { admin_defaults_applied: defaultsApplied },
                error: null,
              }),
            }),
          }),
          upsert: async (row: Record<string, unknown>) => {
            profileUpserts.push(row);
            defaultsApplied = true;
            return { error: null };
          },
        };
      }
      return {
        upsert: async () => ({ error: null }),
      };
    });

    // First link -> applies OFF defaults once
    const first = await createTelegramLinkAction();
    expect(first.deepLink).toContain('https://t.me/Animyx_Dev_bot?start=');
    expect(profileUpserts).toHaveLength(1);
    expect(profileUpserts[0]).toMatchObject({
      notify_new_episode: false,
      notify_final_episode: false,
      notify_sequel: false,
      notify_dub: false,
      notify_ptw_monthly: false,
      admin_defaults_applied: true,
    });

    // Second link (reconnect) -> does NOT overwrite manual choices
    await createTelegramLinkAction();
    expect(profileUpserts).toHaveLength(1);
  });

  it('prevents admin accounts from deleting their account on the server', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'admin-1' } } });
    const res = await deleteUserAccountAction('DELETE');
    expect(res).toEqual({ error: 'Admin accounts cannot be deleted.' });
    expect(mockAdminFrom).not.toHaveBeenCalled();
  });
});
