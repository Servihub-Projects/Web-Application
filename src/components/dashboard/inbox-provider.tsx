'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { usePolling } from '@/src/hooks/usePolling';
import type { Inbox } from '@/src/lib/types';

const POLL_INTERVAL_MS = 30_000;

const InboxContext = createContext<{ inbox: Inbox; refresh: () => Promise<void> } | null>(null);

export function useInbox() {
  const value = useContext(InboxContext);
  if (!value) throw new Error('useInbox must be used inside InboxProvider.');
  return value;
}

export function InboxProvider({ initial, children }: { initial: Inbox; children: React.ReactNode }) {
  const [synced, setSynced] = useState(initial);
  const [inbox, setInbox] = useState(initial);
  if (initial !== synced) {
    setSynced(initial);
    setInbox(initial);
  }

  const refresh = useCallback(async () => {
    const response = await fetch('/api/inbox', { cache: 'no-store' });
    if (response.ok) setInbox(await response.json());
  }, []);
  usePolling(refresh, POLL_INTERVAL_MS);

  return <InboxContext value={{ inbox, refresh }}>{children}</InboxContext>;
}
