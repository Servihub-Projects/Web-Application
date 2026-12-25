import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface MessageLinkProps {
  userId: string;
  bookingId: string;
  className?: string;
}

export default function MessageLink({ userId, bookingId, className }: MessageLinkProps) {
  return (
    <Link
      href={`/dashboard/messages?with=${userId}&booking=${bookingId}`}
      className={cn('inline-flex items-center gap-1 font-medium text-orange-600 hover:text-orange-700', className)}
    >
      <MessageSquare size={13} /> Message
    </Link>
  );
}
