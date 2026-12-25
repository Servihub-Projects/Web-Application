import { FileText } from 'lucide-react';
import { cn, formatFileSize, timeAgo } from '@/src/lib/utils';
import type { Message } from '@/src/lib/types';

interface MessageBubbleProps {
  message: Message;
  isMine: boolean;
}

export function MessageBubble({ message, isMine }: MessageBubbleProps) {
  const { attachment } = message;

  return (
    <div className={cn('flex w-full', isMine ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[min(85%,24rem)] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm',
          isMine
            ? 'rounded-br-md bg-orange-500 text-white'
            : 'rounded-bl-md bg-[var(--dash-bg)] text-[var(--dash-text)] ring-1 ring-[var(--dash-border)]'
        )}
      >
        {message.bookingTitle && (
          <p className="mb-1 break-words text-[11px] font-medium opacity-80">About: {message.bookingTitle}</p>
        )}

        {attachment &&
          (attachment.mimeType.startsWith('image/') ? (
            <a
              href={attachment.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mb-1 block overflow-hidden rounded-lg"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={attachment.url} alt={attachment.name} className="h-48 w-64 max-w-full object-cover" />
            </a>
          ) : (
            <a
              href={attachment.url}
              className={cn(
                'mb-1 flex items-center gap-2 rounded-lg px-2 py-2',
                isMine ? 'bg-orange-600/30' : 'bg-[var(--dash-card)]'
              )}
            >
              <FileText className="h-4 w-4 flex-shrink-0 opacity-80" />
              <span className="min-w-0 flex-1 truncate font-medium">{attachment.name}</span>
              <span className="flex-shrink-0 text-xs opacity-80">{formatFileSize(attachment.size)}</span>
            </a>
          ))}

        {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}

        <p
          suppressHydrationWarning
          className={cn(
            'mt-1 select-none text-right text-[10px]',
            isMine ? 'text-orange-100' : 'text-[var(--dash-text-muted)]'
          )}
        >
          {timeAgo(message.createdAt)}
          {isMine && message.isRead && ' · Read'}
        </p>
      </div>
    </div>
  );
}
