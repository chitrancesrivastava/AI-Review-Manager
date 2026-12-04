import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useWorkspace();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 inset-x-3 sm:inset-x-auto sm:right-4 z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full">
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="text-emerald-600 shrink-0" size={18} />
          ) : toast.type === 'error' ? (
            <AlertCircle className="text-rose-600 shrink-0" size={18} />
          ) : (
            <Info className="text-[#0D9488] shrink-0" size={18} />
          );

        return (
          <div
            key={toast.id}
            className="flex items-start gap-3 rounded-xl border border-[#DCECE8] bg-white p-3.5 shadow-elevated"
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#111827]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[#6B7280] leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(toast.id)}
              className="text-[#9CA3AF] hover:text-[#111827] transition-colors"
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
