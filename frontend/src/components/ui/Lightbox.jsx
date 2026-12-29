// frontend/src/components/ui/Lightbox.jsx
import React, { useEffect } from 'react';
import { IoClose } from 'react-icons/io5';

const Lightbox = ({ images = [], open = false, index = 0, onClose = () => {} }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') document.dispatchEvent(new CustomEvent('lightboxNext'));
      if (e.key === 'ArrowLeft') document.dispatchEvent(new CustomEvent('lightboxPrev'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Media preview"
      className="fixed inset-0 z-[9990] flex items-center justify-center p-4 sm:p-6"
    >
      <div className="absolute inset-0 bg-[#0C090B]/90 backdrop-blur-sm" onClick={onClose} />
      <div className="relative max-w-4xl w-full flex items-center justify-center">
        <img
          src={images[index]}
          alt={`Preview ${index + 1}`}
          className="max-w-full max-h-[82vh] object-contain rounded-xl border border-[#F2EBE2]/12 shadow-2xl"
        />
        <button
          type="button"
          aria-label="Close preview"
          onClick={onClose}
          className="absolute top-3 right-3 h-10 w-10 rounded-full bg-[#181316]/90 border border-[#F2EBE2]/20 text-[#F2EBE2] hover:border-[#C9957A]/60 flex items-center justify-center transition-colors cursor-pointer backdrop-blur-md"
        >
          <IoClose size={20} />
        </button>
      </div>
    </div>
  );
};

export default Lightbox;
