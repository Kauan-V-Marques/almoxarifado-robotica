const CARD = { width: 78, height: 44, rx: 6 };

/** Gestão: os cartões do quadro andam de "a fazer" até "pronto". */
export function PlanScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      {[36, 152, 268].map((x) => (
        <g key={x}>
          <rect x={x} y="62" width="96" height="276" rx="10" fill="#0c1d21" stroke="#2f6a74" strokeWidth="4" />
          <rect x={x + 14} y="78" width="46" height="8" rx="4" fill="#f4f8f7" />
        </g>
      ))}
      <rect x="45" y="156" {...CARD} fill="#7fb7c4" />
      <rect x="45" y="212" {...CARD} fill="#a9bfbe" />
      <rect x="161" y="156" {...CARD} fill="#7fb7c4" />
      <rect x="277" y="156" {...CARD} fill="#a9bfbe" />
      <g className="plan-card">
        <rect x="45" y="100" {...CARD} fill="#f0611f" />
        <path d="M70 122 l10 10 l20 -21" fill="none" stroke="#f4f8f7" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" className="plan-check" />
      </g>
    </svg>
  );
}
