import type { CSSProperties } from 'react';

const TRACES: { d: string; end: [number, number] }[] = [
  { d: 'M150 170 H110 L70 130 V60', end: [70, 60] },
  { d: 'M150 200 H54', end: [54, 200] },
  { d: 'M150 230 H112 L78 264 V340', end: [78, 340] },
  { d: 'M250 170 H286 L330 126 V64', end: [330, 64] },
  { d: 'M250 200 H346', end: [346, 200] },
  { d: 'M250 230 H284 L322 268 V336', end: [322, 336] },
  { d: 'M180 150 V96 L150 66 H132', end: [132, 66] },
  { d: 'M220 150 V108 L262 66', end: [262, 66] },
  { d: 'M180 250 V300 L146 334', end: [146, 334] },
  { d: 'M220 250 V290 L258 328', end: [258, 328] },
];
const PINS = [165, 182, 200, 218, 235];

/** O chip manda pulsos pelas trilhas, e o LED de cada ponta acende quando o pulso chega. */
export function CircuitScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <rect x="22" y="28" width="356" height="344" rx="14" fill="#0c1d21" stroke="#2f6a74" strokeWidth="5" />
      {([[42, 48], [358, 48], [42, 352], [358, 352]] as const).map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="7" fill="none" stroke="#a9bfbe" strokeWidth="4" />
      ))}
      {TRACES.map(({ d, end: [x, y] }, i) => (
        <g key={d} style={{ '--i': i } as CSSProperties}>
          <path d={d} fill="none" stroke="#2f6a74" strokeWidth="6" strokeLinejoin="round" />
          <path d={d} pathLength={100} fill="none" stroke="#ff9a4d" strokeWidth="6" strokeLinejoin="round" className="circuit-pulse" />
          <circle cx={x} cy={y} r="11" fill="#1c4d56" stroke="#a9bfbe" strokeWidth="4" />
          <circle cx={x} cy={y} r="8" fill="#ffb066" className="circuit-led" />
        </g>
      ))}
      <path
        d={PINS.map((p) => `M${p} 140 v120 M140 ${p} h120`).join(' ')}
        stroke="#a9bfbe"
        strokeWidth="6"
      />
      <rect x="150" y="150" width="100" height="100" rx="8" fill="#173f47" stroke="#f4f8f7" strokeWidth="5" />
      <rect x="172" y="172" width="56" height="56" rx="5" fill="#f0611f" className="circuit-core" />
      <circle cx="162" cy="162" r="4" fill="#f4f8f7" />
    </svg>
  );
}
