import { Star } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export default function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          className={cn(star <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-[var(--dash-border)]')}
        />
      ))}
    </span>
  );
}
