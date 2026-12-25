'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { flushSync } from 'react-dom';
import { markConversationReadAction, sendMessageAction } from '@/src/actions/messages';
import { usePolling } from '@/src/hooks/usePolling';
import { uploadMessageFile } from '@/src/lib/upload-image';
import type { Chat, Message, MessagePage } from '@/src/lib/types';
import { useInbox } from '../inbox-provider';
import { ChatHeader } from './chat-header';
import { MessageBubble } from './message-bubble';
import { MessageComposer } from './message-composer';

const POLL_INTERVAL_MS = 5_000;
const NEAR_BOTTOM_PX = 250;

function mergeMessages(...lists: Message[][]): Message[] {
  const byId = new Map<string, Message>();
  for (const message of lists.flat()) {
    const isRead = message.isRead || !!byId.get(message.id)?.isRead;
    byId.set(message.id, { ...message, isRead });
  }
  return [...byId.values()].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1)
  );
}

export function ChatPanel({ chat, currentUserId }: { chat: Chat; currentUserId: string }) {
  const { conversationId, otherUser } = chat;
  const { refresh: refreshInbox } = useInbox();
  const [fetched, setFetched] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(chat.hasMore);
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<{ file: File; previewUrl: string | null } | null>(null);
  const [bookingId, setBookingId] = useState(chat.bookingId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSending, startSending] = useTransition();
  const [isLoadingEarlier, startLoadingEarlier] = useTransition();
  const threadRef = useRef<HTMLDivElement>(null);
  const hasScrolled = useRef(false);

  const messages = useMemo(() => mergeMessages(chat.messages, fetched), [chat.messages, fetched]);
  const lastMessage = messages.at(-1);
  const hasUnread = messages.some((message) => message.senderId !== currentUserId && !message.isRead);

  const fetchPage = async (before?: string): Promise<MessagePage | null> => {
    if (!conversationId) return null;
    const query = before ? `?before=${encodeURIComponent(before)}` : '';
    const response = await fetch(`/api/conversations/${conversationId}/messages${query}`, { cache: 'no-store' });
    return response.ok ? response.json() : null;
  };

  usePolling(async () => {
    const page = await fetchPage();
    if (page) setFetched((current) => mergeMessages(current, page.messages));
  }, POLL_INTERVAL_MS);

  useEffect(() => {
    if (conversationId && hasUnread) {
      void markConversationReadAction(conversationId).then(refreshInbox).catch(() => {});
    }
  }, [conversationId, hasUnread, lastMessage?.id, refreshInbox]);

  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (!hasScrolled.current || lastMessage?.senderId === currentUserId || distance < NEAR_BOTTOM_PX) {
      el.scrollTop = el.scrollHeight;
    }
    hasScrolled.current = true;
  }, [lastMessage?.id, lastMessage?.senderId, currentUserId]);

  const previewUrl = attachment?.previewUrl;
  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const loadEarlier = () => {
    startLoadingEarlier(async () => {
      const page = await fetchPage(messages[0]?.id).catch(() => null);
      if (!page) {
        setError('Earlier messages could not be loaded. Please try again.');
        return;
      }
      // Keeps the message the user was reading in place while older ones appear above it.
      const el = threadRef.current;
      const fromBottom = el ? el.scrollHeight - el.scrollTop : 0;
      flushSync(() => {
        setFetched((current) => mergeMessages(page.messages, current));
        setHasMore(page.hasMore);
      });
      if (el) el.scrollTop = el.scrollHeight - fromBottom;
    });
  };

  const handleFileChange = (file: File | null) => {
    setError(null);
    setAttachment(
      file && { file, previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null }
    );
  };

  const handleSend = () => {
    if (isSending) return;
    setError(null);
    startSending(async () => {
      try {
        const file = attachment ? await uploadMessageFile(attachment.file) : undefined;
        const result = await sendMessageAction({
          recipientId: otherUser.id,
          content: draft,
          bookingId: bookingId || undefined,
          file,
        });
        if (!result.success) {
          setError(result.error);
          return;
        }
        setDraft('');
        setAttachment(null);
      } catch (e) {
        setError(attachment && e instanceof Error ? e.message : 'Your message was not sent. Please try again.');
      }
    });
  };

  return (
    <>
      <ChatHeader partner={otherUser} />

      <div
        ref={threadRef}
        role="log"
        aria-label={`Messages with ${otherUser.name}`}
        className="app-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4 sm:py-4"
      >
        {hasMore && (
          <button
            type="button"
            onClick={loadEarlier}
            disabled={isLoadingEarlier}
            className="mx-auto block text-xs font-medium text-orange-600 hover:text-orange-700 disabled:opacity-50"
          >
            {isLoadingEarlier ? 'Loading…' : 'Load earlier messages'}
          </button>
        )}
        {messages.length === 0 && (
          <p className="py-8 text-center text-sm text-[var(--dash-text-muted)]">
            Send a message to start your conversation with {otherUser.name}.
          </p>
        )}
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} isMine={message.senderId === currentUserId} />
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </p>
      )}

      {chat.bookings.length > 0 && (
        <div className="flex-shrink-0 border-t border-[var(--dash-border)] px-3 pt-2 text-xs text-[var(--dash-text-muted)]">
          <label className="flex items-center gap-2">
            About
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="min-w-0 flex-1 truncate rounded-md border border-[var(--dash-border)] bg-[var(--dash-card)] px-2 py-1 text-[var(--dash-text)] sm:max-w-xs"
            >
              <option value="">No booking</option>
              {chat.bookings.map(({ id, title }) => (
                <option key={id} value={id}>{title}</option>
              ))}
            </select>
          </label>
          {bookingId && (
            <p className="mt-1">ServiHub can read messages about this booking if a problem is reported with it.</p>
          )}
        </div>
      )}

      <MessageComposer
        draft={draft}
        onDraftChange={setDraft}
        onSend={handleSend}
        file={attachment?.file ?? null}
        previewUrl={previewUrl ?? null}
        onFileChange={handleFileChange}
        isSending={isSending}
      />
    </>
  );
}
