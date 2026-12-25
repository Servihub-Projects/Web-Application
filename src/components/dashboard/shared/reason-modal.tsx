'use client';

import { useState } from 'react';
import Modal from './modal';

interface ReasonModalProps {
  title: string;
  description?: string;
  label: string;
  submitLabel: string;
  minLength?: number;
  maxLength: number;
  onSubmit: (reason: string) => void;
  onClose: () => void;
}

export default function ReasonModal({
  title,
  description,
  label,
  submitLabel,
  minLength,
  maxLength,
  onSubmit,
  onClose,
}: ReasonModalProps) {
  const [reason, setReason] = useState('');

  return (
    <Modal title={title} description={description} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(reason);
        }}
      >
        <label htmlFor="reason" className="label">{label}</label>
        <textarea
          id="reason"
          rows={4}
          required
          minLength={minLength}
          maxLength={maxLength}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="input-field resize-none"
        />
        <button type="submit" className="btn-primary mt-4 min-h-10 w-full px-4 text-sm">{submitLabel}</button>
      </form>
    </Modal>
  );
}
