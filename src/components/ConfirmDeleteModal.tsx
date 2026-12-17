import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { EditableButtonControl } from './EditableButtonLabel';

export interface ConfirmDeleteModalProps {
  open: boolean;
  title?: string;
  message?: string;
  itemLabel?: string;
  confirmText?: string;
  cancelText?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export default function ConfirmDeleteModal({
  open,
  title = 'Confirm Delete',
  message = 'Are you sure?',
  itemLabel,
  confirmText = 'Yes',
  cancelText = 'No',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, loading, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-modal-title"
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#253066] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#253066] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-[#EF4444]" />
            </div>
            <h3
              id="confirm-delete-modal-title"
              className="text-sm font-bold text-[#0F172A] dark:text-white truncate"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Close confirmation dialog"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E295E] cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-2">
          <p className="text-sm font-medium text-[#334155] dark:text-slate-200 leading-relaxed">
            {message}
          </p>
          {itemLabel && (
            <div className="px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-xs font-bold text-[#0F172A] dark:text-white break-words">
              {itemLabel}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#141C47] border-t border-[#E2E8F0] dark:border-[#253066] flex items-center justify-end gap-2.5">
          <EditableButtonControl
            buttonId="confirm_delete_modal__cancel"
            section="Confirm Delete Dialog"
            defaultLabel={cancelText}
          >
            {(label) => (
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="px-4 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#2A356B] bg-white dark:bg-[#10173D] text-xs font-semibold text-[#475569] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-[#1E295E] cursor-pointer disabled:opacity-50"
              >
                {label}
              </button>
            )}
          </EditableButtonControl>
          <EditableButtonControl
            buttonId="confirm_delete_modal__confirm"
            section="Confirm Delete Dialog"
            defaultLabel={confirmText}
          >
            {(label) => (
              <button
                type="button"
                onClick={() => void onConfirm()}
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-red-600 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Deleting...' : label}
              </button>
            )}
          </EditableButtonControl>
        </div>
      </div>
    </div>,
    document.body
  );
}
