const DARK = '#0c1d21';

/** Mini sumô visto de cima, virado para a direita: rampa na frente e quatro rodas. */
export function SumoBot({ color }: { color: string }) {
  return (
    <>
      {[-21, 13].flatMap((y) => [-20, 2].map((x) => <rect key={`${x}${y}`} x={x} y={y} width="15" height="8" rx="2.5" fill="#a9bfbe" />))}
      <rect x="-25" y="-16" width="42" height="32" rx="4" fill={color} />
      <path d="M17 -20 L29 -18 V18 L17 20 Z" fill="#f4f8f7" />
      <rect x="-16" y="-8" width="20" height="16" rx="2" fill={DARK} opacity="0.6" />
      <circle cx="10" cy="-8" r="2.6" fill={DARK} />
      <circle cx="10" cy="8" r="2.6" fill={DARK} />
    </>
  );
}

/** Robô de combate: uma barra pesada girando no centro. */
export function SpinnerBot() {
  return (
    <>
      <circle r="27" fill="#f0611f" />
      <circle r="20" fill={DARK} opacity="0.45" />
      <g className="spin-blade">
        <rect x="-46" y="-6" width="92" height="12" rx="3" fill="#f4f8f7" />
        <rect x="-50" y="-10" width="11" height="14" rx="2" fill="#a9bfbe" />
        <rect x="39" y="-4" width="11" height="14" rx="2" fill="#a9bfbe" />
      </g>
      <circle r="8" fill={DARK} />
    </>
  );
}
