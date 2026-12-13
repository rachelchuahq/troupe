import React from 'react';

export type ChipStatus =
  | 'confirmed'
  | 'paid'
  | 'pending'
  | 'review'
  | 'overdue'
  | 'planning'
  | 'done'
  | 'in_progress'
  | 'todo';

interface StatusChipProps {
  status: ChipStatus;
  label?: string;
  className?: string;
}

const CONFIG: Record<
  ChipStatus,
  { bg: string; icon: string; filled?: boolean; defaultLabel: string }
> = {
  confirmed: {
    bg: 'bg-primary-95 text-primary-20',
    icon: 'verified',
    filled: true,
    defaultLabel: 'Confirmed',
  },
  planning: {
    bg: 'bg-tertiary-container text-on-tertiary-container',
    icon: 'edit_calendar',
    defaultLabel: 'Planning',
  },
  paid: {
    bg: 'bg-success-container text-on-success-container',
    icon: 'check_circle',
    filled: true,
    defaultLabel: 'Paid',
  },
  done: {
    bg: 'bg-success-container text-on-success-container',
    icon: 'check_circle',
    filled: true,
    defaultLabel: 'Done',
  },
  pending: {
    bg: 'bg-warning-container text-on-warning-container',
    icon: 'schedule',
    defaultLabel: 'Pending',
  },
  review: {
    bg: 'bg-warning-container text-on-warning-container',
    icon: 'hourglass_top',
    defaultLabel: 'In review',
  },
  in_progress: {
    bg: 'bg-warning-container text-on-warning-container',
    icon: 'pending',
    defaultLabel: 'In progress',
  },
  todo: {
    bg: 'bg-surface-container text-on-surface-variant',
    icon: 'radio_button_unchecked',
    defaultLabel: 'To do',
  },
  overdue: {
    bg: 'bg-error-container text-on-error-container',
    icon: 'error',
    filled: true,
    defaultLabel: 'Overdue',
  },
};

export const StatusChip: React.FC<StatusChipProps> = ({
  status,
  label,
  className = '',
}) => {
  const c = CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-xs px-sm py-xs rounded-full border border-white/25 backdrop-blur-md font-label shrink-0 ${c.bg} ${className}`}
    >
      <span
        className={`material-symbols-outlined text-[13px] ${
          c.filled ? 'icon-filled' : ''
        }`}
        aria-hidden="true"
      >
        {c.icon}
      </span>
      <span className="text-label-sm tabular-nums">{label ?? c.defaultLabel}</span>
    </span>
  );
};
