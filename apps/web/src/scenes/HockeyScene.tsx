import { SumoBot } from './robots';

/** Tabela na lateral, chute, gol: o disco segue a jogada e a luz do gol acende. */
export function HockeyScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <rect x="28" y="70" width="344" height="260" rx="62" fill="#0c1d21" stroke="#f4f8f7" strokeWidth="11" />
      <path d="M200 76 V324" stroke="#c9471f" strokeWidth="6" />
      <circle cx="200" cy="200" r="42" fill="none" stroke="#7fb7c4" strokeWidth="6" />
      <path d="M34 156 h22 v88 h-22" fill="none" stroke="#a9bfbe" strokeWidth="7" />
      <path d="M366 156 h-22 v88 h22" fill="none" stroke="#a9bfbe" strokeWidth="7" />
      <circle className="hockey-light" cx="372" cy="200" r="17" fill="#ff8a3d" />
      <g className="hockey-keeper">
        <g transform="scale(-0.95 0.95)">
          <SumoBot color="#7fb7c4" />
        </g>
      </g>
      <g className="hockey-striker">
        <SumoBot color="#f0611f" />
      </g>
      <circle className="hockey-puck" r="10" fill="#f4f8f7" stroke="#0c1d21" strokeWidth="2" />
    </svg>
  );
}
