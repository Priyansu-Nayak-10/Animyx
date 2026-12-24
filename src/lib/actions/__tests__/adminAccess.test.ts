import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockCreateClient,
  mockCreateAdminClient,
  mockIsAdminUser,
  mockGetStudiosAndCreators,
  mockRevalidateTag,
} = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockCreateAdminClient: vi.fn(),
  mockIsAdminUser: vi.fn(),
  mockGetStudiosAndCreators: vi.fn(),
  mockRevalidateTag: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidateTag: mockRevalidateTag,
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: mockCreateClient,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mockCreateAdminClient,
}));

vi.mock('@/lib/auth/roles', () => ({
  isAdminUser: mockIsAdminUser,
  getUserBotEnv: vi.fn(() => 'prod'),
}));

vi.mock('@/lib/anilist/features', () => ({
  getStudiosAndCreators: mockGetStudiosAndCreators,
}));

vi.mock('@/lib/notifications/telegram', () => ({
  getTelegramBotConfig: vi.fn(() => ({ username: 'bot' })),
  sendTelegramAlert: vi.fn(),
}));

import {
  getAdminDashboardAction,
  refreshStudiosAndCreatorsCacheAction,
} from '../admin';
import { sendTelegramTestAction } from '../alerts';

describe('admin access checks', () => {
  beforeEach(() => {
    mockCreateClient.mockReset();
    mockCreateAdminClient.mockReset();
    mockIsAdminUser.mockReset();
    mockGetStudiosAndCreators.mockReset();
    mockRevalidateTag.mockReset();
  });

  it('rejects unauthenticated users on all admin actions', async () => {
    mockCreateClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: null } }) },
    });

    expect(await getAdminDashboardAction()).toEqual({ error: 'Not authenticated' });
    expect(await refreshStudiosAndCreatorsCacheAction()).toEqual({
      error: 'Not authenticated',
    });
    expect(await sendTelegramTestAction()).toEqual({ error: 'Not authenticated' });
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
  });

  it('rejects non-admin users on all admin actions without touching DB or AniList', async () => {
    mockCreateClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: 'normal-user' } } }) },
    });
    mockIsAdminUser.mockReturnValue(false);

    expect(await getAdminDashboardAction()).toEqual({ error: 'Forbidden' });
    expect(await refreshStudiosAndCreatorsCacheAction()).toEqual({ error: 'Forbidden' });
    expect(await sendTelegramTestAction()).toEqual({
      error: 'Only admins can send test alerts',
    });
    expect(mockCreateAdminClient).not.toHaveBeenCalled();
    expect(mockGetStudiosAndCreators).not.toHaveBeenCalled();
  });

  it('keeps the existing cache if refreshStudiosAndCreatorsCacheAction fails', async () => {
    mockCreateClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: 'admin-user' } } }) },
    });
    mockIsAdminUser.mockReturnValue(true);
    mockGetStudiosAndCreators.mockRejectedValueOnce(new Error('AniList 429'));

    const res = await refreshStudiosAndCreatorsCacheAction();
    expect(res.ok).toBeUndefined();
    expect(res.error).toContain('Kept the existing cached list');
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it('revalidates the studios-and-creators tag only when refresh succeeds', async () => {
    mockCreateClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: 'admin-user' } } }) },
    });
    mockIsAdminUser.mockReturnValue(true);
    mockGetStudiosAndCreators.mockResolvedValueOnce({
      studios: [{ id: 1 }],
      creators: [{ id: 2 }, { id: 3 }],
    });

    const res = await refreshStudiosAndCreatorsCacheAction();
    expect(res).toEqual({ ok: true, studiosCount: 1, creatorsCount: 2 });
    expect(mockRevalidateTag).toHaveBeenCalledWith('studios-and-creators', 'max');
  });
});
