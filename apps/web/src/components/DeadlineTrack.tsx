import type { Loan } from '@almox/shared';
import type { CSSProperties } from 'react';

import { deadlineProgress, daysUntil, deadlineText } from './deadline';
import { Robot } from './Robot';

/** Quanto do prazo já passou: o robô sai da retirada e chega na bandeira no dia de devolver. */
export function DeadlineTrack({ loan }: { loan: Loan }) {
  return (
    <div className="mt-1.5 w-40 max-w-full">
      <div aria-hidden="true" className="relative h-5 rounded-sm bg-mat">
        <span className="absolute inset-x-1.5 top-1/2 h-0.5 -translate-y-1/2 bg-[#f4f8f7]" />
        <svg viewBox="0 0 12 16" className="absolute top-0.5 right-1 h-4 w-3">
          <path d="M2 1 V15" stroke="#f4f8f7" strokeWidth="1.5" />
          <path d="M2 1 H11 V8 H2 Z" fill={loan.overdue ? '#e5484d' : '#f4f8f7'} />
          <path d="M5 1 h3 v3.5 h-3 z M2 4.5 h3 V8 h-3 z M8 4.5 h3 V8 h-3 z" fill="#12383f" />
        </svg>
        <div className="deadline-robot absolute inset-y-0 right-9 left-0.5" style={{ '--p': deadlineProgress(loan) } as CSSProperties}>
          <span className="absolute top-1/2 left-0 -translate-y-1/2 rotate-90">
            <Robot size={18} />
          </span>
        </div>
      </div>
      <p className={`mt-0.5 text-xs ${loan.overdue ? 'font-semibold text-red-700 dark:text-red-400' : 'text-zinc-500'}`}>
        {deadlineText(daysUntil(loan.dueAt))}
      </p>
    </div>
  );
}
