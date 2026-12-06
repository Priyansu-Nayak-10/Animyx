/**
 * Notifications module (Phase 2+)
 *
 * TODO: Wire Telegram BotFather deep-link + webhook after user approval.
 * TODO: Wire Web Push (VAPID) delivery alongside in-app alerts.
 * TODO: Add scheduled episode/sequel/finished-airing check job reading `wishlist` flags.
 */

export type AlertType = 'new_release' | 'next_season' | 'finished';

export interface NotificationPayload {
  userId: string;
  malId: number;
  type: AlertType;
  message: string;
}

export async function dispatchAlert(payload: NotificationPayload): Promise<void> {
  void payload;
  // TODO: Implement unified alert dispatch (in-app + Telegram + Web Push).
}
