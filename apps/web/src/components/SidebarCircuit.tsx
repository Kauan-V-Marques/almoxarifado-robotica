import type { CSSProperties } from 'react';

const TRACES = ['M22 0 V60 L52 90 V200', 'M80 200 V120 L110 90 H150', 'M130 200 V150 L170 110 V40', 'M200 200 V140 L215 125 V70'];

/** Trilhas de circuito saindo da linha do menu, com pulsos de vez em quando. */
export function SidebarCircuit() {
  return (
    <svg viewBox="0 0 240 200" className="mt-auto hidden w-full lg:block [@media(height<44rem)]:lg:hidden" aria-hidden="true">
      {TRACES.map((d, i) => (
        <g key={d} style={{ '--i': i * 2 } as CSSProperties}>
          <path d={d} fill="none" stroke="#1c4d56" strokeWidth="4" strokeLinejoin="round" />
          <path d={d} pathLength={100} fill="none" stroke="#f0611f" strokeWidth="4" strokeLinejoin="round" className="circuit-pulse" />
        </g>
      ))}
      {([[150, 90], [170, 40], [215, 70]] as const).map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="6" fill="#12383f" stroke="#2f6a74" strokeWidth="4" />
      ))}
    </svg>
  );
}
