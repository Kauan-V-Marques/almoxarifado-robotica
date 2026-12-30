import { RobotShape } from '../components/Robot';

const TRACK =
  'M130 140 H400 A80 80 0 0 1 400 300 H270 A60 60 0 0 0 270 420 H430 A70 70 0 0 1 500 490 V600 A80 80 0 0 1 420 680 H340 A60 60 0 0 1 280 620 V590 A45 45 0 0 0 190 590 V640 A50 50 0 0 1 90 640 V180 A40 40 0 0 1 130 140 Z';

/** Pista de seguidor de linha com o robô dando voltas. */
export function LineScene({ className }: { className?: string }) {
  return (
    <svg viewBox="50 100 490 620" className={className} aria-hidden="true">
      <path d={TRACK} fill="none" stroke="#f4f8f7" strokeWidth="13" />
      <path d={TRACK} pathLength={100} fill="none" stroke="#f0611f" strokeWidth="13" className="lap-glow" />
      {/* Marcas de largada e de curva, ao lado da linha, como nas pistas oficiais */}
      <path d="M180 162 v22 M250 162 v22 M456 470 h-22 M112 300 h22" stroke="#f4f8f7" strokeWidth="9" />
      <g className="lap-robot" style={{ offsetPath: `path('${TRACK}')` }}>
        <g transform="scale(2.3)">
          <RobotShape />
        </g>
      </g>
    </svg>
  );
}
