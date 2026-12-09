import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { SiteAdvertisement } from '../lib/advertisements';

interface AdvertisementPopupModalProps {
  advertisement: SiteAdvertisement | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function AdvertisementPopupModal({
  advertisement,
  isOpen,
  onClose,
}: AdvertisementPopupModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !advertisement || !advertisement.text.trim()) {
    return null;
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Important Notice"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[400px] rounded-[12px] bg-white border border-slate-200 shadow-2xl p-6 text-slate-900"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-950 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pt-2 pb-1 px-1">
          <p className="text-center text-sm sm:text-[15px] font-semibold leading-relaxed text-slate-800 whitespace-pre-line">
            {advertisement.text}
          </p>
        </div>
      </div>
    </div>
  );
}
