import { SpinnerBot, SumoBot } from './robots';

const SPARKS = Array.from({ length: 12 }, (_, i) => i * 30 + 8);

/** A barra giratória acerta o adversário, solta faíscas e joga ele longe. */
export function CombatScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <path d="M78 28 H322 L372 78 V322 L322 372 H78 L28 322 V78 Z" fill="#0c1d21" stroke="#f4f8f7" strokeWidth="11" />
      {/* Cantos de perigo */}
      <path d="M48 98 L98 48 M48 122 L122 48 M302 352 L352 302 M278 352 L352 278" stroke="#f0a11f" strokeWidth="9" />
      <g className="combat-victim">
        <g transform="scale(-1.2 1.2)">
          <SumoBot color="#7fb7c4" />
        </g>
      </g>
      <g className="combat-spinner">
        <SpinnerBot />
      </g>
      <g transform="translate(232 200)">
        <g className="combat-sparks" stroke="#ffc46b" strokeWidth="5" strokeLinecap="round">
          {SPARKS.map((angle, i) => (
            <path key={angle} d={`M26 0 h${i % 2 ? 26 : 44}`} transform={`rotate(${angle})`} />
          ))}
        </g>
      </g>
    </svg>
  );
}
