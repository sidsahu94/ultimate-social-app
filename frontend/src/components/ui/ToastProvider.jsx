// frontend/src/components/ui/ToastProvider.jsx
import React, { createContext, useContext, useState, useCallback } from 'react';
import { IoClose, IoCheckmarkCircleOutline, IoAlertCircleOutline, IoInformationCircleOutline } from 'react-icons/io5';

const ToastContext = createContext();
export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const add = useCallback((msg, opts = {}) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const toast = { id, msg, type: opts.type || 'info', timeout: opts.timeout ?? 3500 };
    setToasts((t) => [toast, ...t]);
    if (toast.timeout > 0) setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), toast.timeout);
    return id;
  }, []);
  const remove = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  return (
    <ToastContext.Provider value={{ add, remove }}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 left-4 sm:left-auto sm:right-6 bottom-24 md:bottom-6 z-[9500] flex flex-col gap-2.5 pointer-events-none"
      >
        {toasts.map((t) => {
          let style = 'bg-[#181316]/95 text-[#F2EBE2] border border-[#C9957A]/35';
          let icon = <IoInformationCircleOutline size={18} className="text-[#C9957A] shrink-0" />;
          if (t.type === 'error') {
            style = 'bg-[#2C1216]/95 text-[#F2EBE2] border border-[#8B1E2B]/70';
            icon = <IoAlertCircleOutline size={18} className="text-[#E07A85] shrink-0" />;
          } else if (t.type === 'success') {
            style = 'bg-[#102926]/95 text-[#F2EBE2] border border-[#2E7D73]/60';
            icon = <IoCheckmarkCircleOutline size={18} className="text-[#69B5AB] shrink-0" />;
          }
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto sm:max-w-sm px-4 py-3 rounded-xl text-sm backdrop-blur-md shadow-[0_16px_40px_-14px_rgba(0,0,0,0.85)] transition-all duration-200 ${style}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {icon}
                  <div className="font-medium leading-snug">{t.msg}</div>
                </div>
                <button
                  type="button"
                  onClick={() => remove(t.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-md opacity-70 hover:opacity-100 hover:bg-[#F2EBE2]/10 transition-colors cursor-pointer shrink-0"
                >
                  <IoClose size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
