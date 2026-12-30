import { Check, X } from 'lucide-react';

import { useToast } from './toast';

export function Toaster() {
  const toast = useToast();
  return (
    <div role="status" aria-label="Avisos" className="pointer-events-none fixed inset-x-4 bottom-5 z-[60] flex justify-center">
      {toast && (
        <p
          key={toast.id}
          className="toast flex items-center gap-2.5 rounded-lg bg-zinc-900 py-2.5 pr-4 pl-3 text-sm font-medium text-white shadow-xl dark:bg-zinc-100 dark:text-zinc-900"
        >
          <span className={`rounded-full p-0.5 text-white ${toast.tone === 'error' ? 'bg-red-600' : 'bg-emerald-600'}`}>
            {toast.tone === 'error' ? <X size={14} strokeWidth={3} /> : <Check size={14} strokeWidth={3} />}
          </span>
          {toast.text}
        </p>
      )}
    </div>
  );
}
