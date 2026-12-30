import { RobotShape } from '../components/Robot';

/**
 * Resposta a pegar ou devolver: o robô segue a linha e tira a caixa da prateleira, ou a guarda.
 * Toca uma vez; sem animação, o desenho é o do final.
 */
export function ShelfScene({ action, className }: { action: 'borrow' | 'return'; className?: string }) {
  return (
    <svg viewBox="0 0 128 44" className={`shelf-${action} ${className ?? ''}`} aria-hidden="true">
      <rect width="128" height="44" fill="#12383f" />
      <path d="M0 22 H100" stroke="#f4f8f7" strokeWidth="3" />
      <rect x="99" y="3" width="25" height="38" rx="2" fill="#0c1d21" stroke="#7fb7c4" strokeWidth="2" />
      <path d="M99 14 h25 M99 30 h25" stroke="#7fb7c4" strokeWidth="2" />
      <rect x="104" y="6" width="7" height="6" rx="1" fill="#7fb7c4" />
      <rect x="110" y="33" width="9" height="6" rx="1" fill="#7fb7c4" />
      <g className="shelf-robot">
        <g className="shelf-turn">
          <g transform="rotate(90)">
            <RobotShape />
          </g>
        </g>
      </g>
      <g className="shelf-box">
        <rect x="-6" y="-6" width="12" height="12" rx="1.5" fill="#ffb066" stroke="#12383f" strokeWidth="1" />
        <path d="M0 -6 v12" stroke="#b03807" strokeWidth="2" />
      </g>
    </svg>
  );
}
