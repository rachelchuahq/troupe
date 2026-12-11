import React from 'react';

interface ConfirmDeleteOverlayProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  subtitle?: string;
  fullPage?: boolean;
}

export const ConfirmDeleteOverlay: React.FC<ConfirmDeleteOverlayProps> = ({
  open,
  onConfirm,
  onCancel,
  subtitle,
  fullPage = false,
}) => {
  if (!open) return null;

  if (fullPage) {
    return (
      <div
        onClick={onCancel}
        className="fixed inset-0 z-50 bg-surface/65 backdrop-blur-md flex items-center justify-center px-page-margin"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[340px] rounded-xl bg-surface-container-lowest border border-outline-variant p-xl shadow-xl flex flex-col items-center text-center gap-md"
        >
          <div className="flex flex-col gap-xs">
            <span className="font-headline text-title-md text-on-surface">
              Are you sure to delete?
            </span>
            {subtitle && (
              <span className="font-body text-body-sm text-on-surface-variant">
                {subtitle}
              </span>
            )}
          </div>
          <div className="flex items-center gap-sm w-full">
            <button
              type="button"
              onClick={onConfirm}
              className="flex-1 min-h-[42px] px-md rounded-md bg-error text-on-error font-label text-label-md hover:opacity-90 transition-opacity"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 min-h-[42px] px-md rounded-md bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-low transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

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
