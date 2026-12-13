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
        className="fixed inset-0 z-50 bg-[#2F4358]/60 backdrop-blur-md flex items-center justify-center px-page-margin"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[340px] rounded-[32px] bg-[#26384C]/88 backdrop-blur-xl border border-white/30 p-xl shadow-xl flex flex-col items-center text-center gap-md text-white"
        >
          <div className="flex flex-col gap-xs">
            <span className="font-headline text-title-md text-white">
              Are you sure?
            </span>
            {subtitle && (
              <span className="font-body text-body-sm text-white/75">
                {subtitle}
              </span>
            )}
          </div>
          <div className="flex items-center gap-sm w-full">
            <button
              type="button"
              onClick={onConfirm}
              className="flex-1 min-h-[42px] px-md rounded-full bg-[#E85D4A] text-white font-label text-label-md hover:opacity-90 transition-opacity"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 min-h-[42px] px-md rounded-full bg-white/18 text-white border border-white/30 font-label text-label-md hover:bg-white/25 transition-colors"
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
      className="absolute inset-0 z-20 bg-[#26384C]/88 backdrop-blur-xl border border-white/30 p-md flex flex-col items-center justify-center text-center gap-sm rounded-[32px] text-white"
    >
      <div className="flex flex-col gap-[2px]">
        <span className="font-headline text-title-md text-white">
          Are you sure?
        </span>
        {subtitle && (
          <span className="font-body text-body-sm text-white/75 line-clamp-1">
            {subtitle}
          </span>
        )}
      </div>
      <div className="flex items-center gap-sm w-full max-w-[220px]">
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 min-h-[38px] px-md rounded-full bg-[#E85D4A] text-white font-label text-label-md hover:opacity-90 transition-opacity"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 min-h-[38px] px-md rounded-full bg-white/18 text-white border border-white/30 font-label text-label-md hover:bg-white/25 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
