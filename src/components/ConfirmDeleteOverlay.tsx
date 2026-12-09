import React from 'react';

interface ConfirmDeleteOverlayProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  subtitle?: string;
}

export const ConfirmDeleteOverlay: React.FC<ConfirmDeleteOverlayProps> = ({
  open,
  onConfirm,
  onCancel,
  subtitle,
}) => {
  if (!open) return null;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute inset-0 z-10 bg-surface/70 backdrop-blur-sm p-md flex flex-col items-center justify-center text-center gap-sm rounded-[inherit]"
    >
      <div className="flex flex-col gap-[2px]">
        <span className="font-headline text-title-md text-on-surface">
          Are you sure to delete?
        </span>
        {subtitle && (
          <span className="font-body text-body-sm text-on-surface-variant line-clamp-1">
            {subtitle}
          </span>
        )}
      </div>
      <div className="flex items-center gap-sm w-full max-w-[220px]">
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 min-h-[38px] px-md rounded-md bg-error text-on-error font-label text-label-md hover:opacity-90 transition-opacity"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 min-h-[38px] px-md rounded-md bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-low transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
