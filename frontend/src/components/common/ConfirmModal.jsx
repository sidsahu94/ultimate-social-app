import React, { useEffect } from "react";
import { IoWarningOutline, IoClose } from "react-icons/io5";

/**
 * Accessible confirmation modal replacing blocking native window.confirm() dialogs.
 */
export default function ConfirmModal({
  open,
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  confirmText = "Confirm",
  cancelText = "Cancel",
  danger = true,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onCancel?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#12090e]/95 p-5 shadow-2xl text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                danger ? "bg-rose-500/20 text-rose-400" : "bg-primary/20 text-primary"
              }`}
            >
              <IoWarningOutline className="h-5 w-5" />
            </div>
            <h3 id="confirm-modal-title" className="text-base font-bold leading-snug">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white transition"
            aria-label="Close dialog"
          >
            <IoClose className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-white/75 leading-relaxed">{message}</p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white/85 hover:bg-white/10 transition"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-xs font-bold text-white transition ${
              danger
                ? "bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-900/30"
                : "bg-primary hover:bg-primary/90 shadow-lg shadow-primary/30"
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
