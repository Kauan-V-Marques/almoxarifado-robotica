import { SumoBot } from './robots';

/** Dois robôs partem das linhas, batem de frente, e o laranja empurra o outro para fora do dojô. */
export function SumoScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <circle cx="200" cy="200" r="172" fill="#0c1d21" stroke="#f4f8f7" strokeWidth="13" />
      <path d="M172 158 v84 M228 158 v84" stroke="#b7652f" strokeWidth="9" />
      <g className="sumo-rival">
        <g transform="scale(-1.25 1.25)">
          <SumoBot color="#7fb7c4" />
        </g>
      </g>
      <g className="sumo-winner">
        <g transform="scale(1.25)">
          <SumoBot color="#f0611f" />
        </g>
      </g>
      <g className="sumo-dust" fill="none" stroke="#f4f8f7" strokeWidth="4" strokeLinecap="round">
        <path d="M-6 -44 l-10 -20 M8 -46 l6 -22 M-6 44 l-10 20 M8 46 l6 22" />
      </g>
    </svg>
  );
}
