import { clsx, type ClassValue } from 'clsx';
import { format, formatDistanceToNow } from 'date-fns';
import type { BookingStatus, CurrencyCode, UserRole } from '@/src/lib/types';
import { getCurrency } from '@/src/lib/constants/currencies';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

function formatNaira(amount: number): string {
  return `₦${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

/** Shows the exact naira amount, followed by an estimate in the viewer's currency. */
export function formatPrice(amountInNGN: number, currency: CurrencyCode = 'NGN'): string {
  const naira = formatNaira(amountInNGN);
  if (currency === 'NGN') return naira;

  const { symbol, rateToNGN } = getCurrency(currency);
  const estimate = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountInNGN / rateToNGN);
  return `${naira} (≈\u00a0${symbol}${estimate})`;
}

// Legacy alias — kept for backward compat, defaults to NGN.
export function formatCurrency(amount: number): string {
  return formatPrice(amount, 'NGN');
}

export function formatDate(dateString: string): string {
  return format(new Date(dateString), 'MMM d, yyyy');
}

export function timeAgo(dateString: string): string {
  return formatDistanceToNow(new Date(dateString), { addSuffix: true });
}

export function roleLabel(role: UserRole): string {
  return { CLIENT: 'Client', PROVIDER: 'Provider', ADMIN: 'Admin' }[role];
}

export function bookingStatusLabel(status: BookingStatus): string {
  const labels: Record<BookingStatus, string> = {
    PROPOSAL_SENT: 'Proposal Sent',
    PENDING: 'Pending',
    ACCEPTED: 'Accepted',
    IN_PROGRESS: 'In Progress',
    COMPLETED_PENDING_CONFIRMATION: 'Awaiting Confirmation',
    COMPLETED: 'Completed',
    DECLINED: 'Declined',
    CANCELLED: 'Cancelled',
    DISPUTED: 'Disputed',
  };
  return labels[status];
}

export function bookingStatusColor(status: BookingStatus): string {
  const colors: Record<BookingStatus, string> = {
    PROPOSAL_SENT: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:border-purple-900/60',
    PENDING: 'bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-950/30 dark:border-yellow-900/60',
    ACCEPTED: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:border-blue-900/60',
    IN_PROGRESS: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/30 dark:border-orange-900/60',
    COMPLETED_PENDING_CONFIRMATION: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/30 dark:border-teal-900/60',
    COMPLETED: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/30 dark:border-green-900/60',
    DECLINED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:border-red-900/60',
    CANCELLED: 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/40 dark:border-slate-700',
    DISPUTED: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900/60',
  };
  return colors[status];
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
}

export function initials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}
