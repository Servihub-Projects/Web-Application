import type { ConversationSummary } from '@/src/lib/types';
import { ConversationListItem } from './conversation-list-item';

interface ConversationListProps {
  conversations: ConversationSummary[];
  activeUserId: string | null;
  className?: string;
}

export function ConversationList({ conversations, activeUserId, className }: ConversationListProps) {
  return (
    <aside className={className}>
      <div className="flex h-14 flex-shrink-0 items-center border-b border-[var(--dash-border)] px-4">
        <p className="text-sm font-semibold text-[var(--dash-text)]">Conversations</p>
      </div>

      <div className="app-scrollbar min-h-0 flex-1 divide-y divide-[var(--dash-border)] overflow-y-auto overscroll-contain">
        {conversations.length === 0 && (
          <p className="px-4 py-6 text-sm text-[var(--dash-text-muted)]">No conversations yet.</p>
        )}
        {conversations.map((conversation) => (
          <ConversationListItem
            key={conversation.id}
            conversation={conversation}
            isActive={conversation.otherUser.id === activeUserId}
          />
        ))}
      </div>
    </aside>
  );
}
