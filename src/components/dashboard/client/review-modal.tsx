'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import type { BookingWithDetails } from '@/src/lib/types';
import Modal from '../shared/modal';

const LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

interface ReviewModalProps {
  booking: BookingWithDetails;
  isPending: boolean;
  onSubmit: (rating: number, comment: string) => void;
  onClose: () => void;
}

export default function ReviewModal({ booking, isPending, onSubmit, onClose }: ReviewModalProps) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  return (
    <Modal
      title={`Review ${booking.provider?.name ?? 'your provider'}`}
      description={booking.jobRequestTitle ?? booking.service.title}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(rating, comment);
        }}
        className="space-y-4"
      >
        <fieldset>
          <legend className="label">Your rating</legend>
          <div className="flex items-center gap-1">
            {LABELS.map((label, index) => {
              const value = index + 1;
              return (
                <label key={value} className="cursor-pointer rounded p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-orange-400">
                  <input
                    type="radio"
                    name="rating"
                    value={value}
                    checked={rating === value}
                    onChange={() => setRating(value)}
                    className="sr-only"
                  />
                  <span className="sr-only">{`${value} star${value === 1 ? '' : 's'}, ${label}`}</span>
                  <Star
                    size={28}
                    aria-hidden
                    className={cn(value <= rating ? 'fill-amber-400 text-amber-400' : 'text-[var(--dash-text-muted)]')}
                  />
                </label>
              );
            })}
            <span className="ml-2 text-sm text-[var(--dash-text-muted)]">{LABELS[rating - 1]}</span>
          </div>
        </fieldset>

        <div>
          <label htmlFor="review-comment" className="label">Your review (optional)</label>
          <textarea
            id="review-comment"
            rows={4}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="input-field resize-none"
          />
        </div>

        <p className="text-xs text-[var(--dash-text-muted)]">
          Your review is public, with your first name and last initial. It cannot be changed later.
        </p>
        <button type="submit" disabled={rating === 0 || isPending} className="btn-primary min-h-10 w-full px-4 text-sm">
          Post review
        </button>
      </form>
    </Modal>
  );
}
