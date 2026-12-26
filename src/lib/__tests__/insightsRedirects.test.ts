import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockRedirect } = vi.hoisted(() => ({
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: mockRedirect,
}));

vi.mock('@/lib/actions/profile', () => ({
  getProfileHeaderAction: vi.fn(),
  getInsightsDashboardAction: vi.fn(async () => ({ error: 'Not authenticated' })),
}));

vi.mock('@/lib/actions/settings', () => ({
  getSettingsInitialDataAction: vi.fn(),
}));

vi.mock('@/lib/actions/admin', () => ({
  getAdminDashboardAction: vi.fn(),
}));

import ProfilePage from '@/app/profile/page';
import { proxy } from '@/proxy';

describe('insights & profile redirects', () => {
  it('redirects /profile?tab=overview to /insights', async () => {
    await expect(
      ProfilePage({ searchParams: Promise.resolve({ tab: 'overview' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/insights');
  });

  it('redirects /profile?tab=insights to /insights', async () => {
    await expect(
      ProfilePage({ searchParams: Promise.resolve({ tab: 'insights' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/insights');
  });

  it('redirects signed-out requests to /insights to /login?next=%2Finsights', async () => {
    const req = new NextRequest('http://localhost:3000/insights');
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/login?next=%2Finsights');
  });
});
