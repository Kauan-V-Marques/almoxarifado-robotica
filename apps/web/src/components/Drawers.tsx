import type { ComponentItem, Stock } from '@almox/shared';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';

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
                className="drawer group flex h-full min-h-32 flex-col justify-between gap-3 rounded-lg border-t border-white/15 bg-mat-light p-3 text-white focus-visible:outline-3 focus-visible:outline-orange-400"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="rounded-sm bg-[#f4f8f7] px-2 py-0.5 text-sm font-semibold text-zinc-900 [overflow-wrap:anywhere]">
                    {stock.name}
                  </span>
                  <span
                    className={`mt-1.5 size-2.5 shrink-0 rounded-full ${low > 0 ? 'bg-orange-400 shadow-[0_0_10px_2px_#fb923c]' : 'bg-white/15'}`}
                  />
                </span>
                <span
                  aria-hidden="true"
                  className="mx-auto h-2 w-16 rounded-full bg-black/35 transition-colors group-hover:bg-orange-400 group-focus-visible:bg-orange-400"
                />
                <span className="flex items-baseline justify-between gap-2 text-sm text-white/80">
                  <span>
                    <span className="font-display text-2xl font-bold text-white">{stock.components}</span>{' '}
                    {stock.components === 1 ? 'tipo' : 'tipos'}
                  </span>
                  {low > 0 && <span className="text-right text-orange-200">{low} para repor</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
