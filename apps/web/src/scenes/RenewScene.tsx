import { RobotShape } from '../components/Robot';

/**
 * Resposta a pedir mais prazo: a bandeira de chegada pula para a frente e o robô ganha pista.
 * Toca uma vez; sem animação, o desenho é o do final.
 */
export function RenewScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 128 44" className={className} aria-hidden="true">
      <rect width="128" height="44" fill="#12383f" />
      <path d="M0 22 H128" stroke="#f4f8f7" strokeWidth="3" />
      <g className="renew-flag">
        <path d="M0 14 V-17" stroke="#7fb7c4" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="1" y="-17" width="15" height="12" fill="#f4f8f7" />
        <path d="M1 -17 h5 v4 h-5 z M11 -17 h5 v4 h-5 z M6 -13 h5 v4 h-5 z M1 -9 h5 v4 h-5 z M11 -9 h5 v4 h-5 z" fill="#0c1d21" />
      </g>
      <g className="renew-robot">
        <g transform="rotate(90)">
          <RobotShape />
        </g>
      </g>
    </svg>
  );
}
