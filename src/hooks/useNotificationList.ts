import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  dismissNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  type NotificationActionResult,
} from '@/src/actions/notifications';
import type { Notification } from '@/src/lib/types';

/** Shows changes at once and puts the list back if saving them fails. */
export function useNotificationList(source: Notification[]) {
  const [synced, setSynced] = useState(source);
  const [items, setItems] = useState(source);
  const [, startTransition] = useTransition();
  if (source !== synced) {
    setSynced(source);
    setItems(source);
  }

  const change = (next: Notification[], action: () => Promise<NotificationActionResult>) => {
    setItems(next);
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        toast.error(result.error);
        setItems(source);
      }
    });
  };

  return {
    items,
    markRead: (id: string) => {
      if (items.some((item) => item.id === id && !item.isRead)) {
        change(
          items.map((item) => (item.id === id ? { ...item, isRead: true } : item)),
          () => markNotificationReadAction(id)
        );
      }
    },
    markAllRead: () => change(items.map((item) => ({ ...item, isRead: true })), markAllNotificationsReadAction),
    dismiss: (id: string) => change(items.filter((item) => item.id !== id), () => dismissNotificationAction(id)),
  };
}
