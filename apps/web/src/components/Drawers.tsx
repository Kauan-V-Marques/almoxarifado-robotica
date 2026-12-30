import type { ComponentItem, Stock } from '@almox/shared';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';

import { StockScene } from '../scenes';

/** O almoxarifado como um gaveteiro: uma gaveta por estoque, com luz acesa quando há peça para repor. */
export function Drawers({ stocks, lowStock }: { stocks: Stock[]; lowStock: ComponentItem[] }) {
  if (stocks.length === 0) return null;
  return (
    <section aria-label="Estoques" className="rounded-2xl bg-mat p-3 sm:p-4">
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
        {stocks.map((stock, index) => {
          const low = lowStock.filter((item) => item.stockId === stock.id).length;
          return (
            <li key={stock.id}>
              <Link
                to={`/componentes?estoque=${stock.id}`}
                style={{ '--i': index } as CSSProperties}
                className="drawer group relative flex h-full overflow-hidden min-h-32 flex-col justify-between gap-3 rounded-lg border-t border-white/15 bg-mat-light p-3 text-white focus-visible:outline-3 focus-visible:outline-orange-400"
              >
                {/* Parada, até o mouse ou o foco chegar na gaveta */}
                <StockScene stock={stock.name} className="drawer-scene pointer-events-none absolute top-1/2 -right-7 size-36 -translate-y-1/2 opacity-60 [mask-image:linear-gradient(to_right,transparent,#000_45%)] transition duration-300 group-hover:scale-110 group-hover:opacity-90 group-focus-visible:opacity-90" />
                <span className="relative flex items-start gap-2.5">
                  <span className="rounded-sm bg-[#f4f8f7] px-2 py-0.5 text-sm font-semibold text-zinc-900 [overflow-wrap:anywhere]">
                    {stock.name}
                  </span>
                  <span
                    className={`mt-1.5 size-2.5 shrink-0 rounded-full ${low > 0 ? 'bg-orange-400 shadow-[0_0_10px_2px_#fb923c]' : 'bg-white/20'}`}
                  />
                </span>
                <span
                  aria-hidden="true"
                  className="relative h-2 w-16 rounded-full bg-black/35 transition-colors group-hover:bg-orange-400 group-focus-visible:bg-orange-400"
                />
                <span className="relative flex flex-wrap items-baseline gap-x-3 text-sm text-white/80">
                  <span>
                    <span className="font-display text-2xl font-bold text-white">{stock.components}</span>{' '}
                    {stock.components === 1 ? 'tipo' : 'tipos'}
                  </span>
                  {low > 0 && <span className="font-semibold text-orange-200">{low} para repor</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
