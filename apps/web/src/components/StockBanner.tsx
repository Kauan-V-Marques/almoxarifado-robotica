import type { ComponentItem, Stock } from '@almox/shared';

import { StockScene } from '../scenes';

/** Faixa do estoque aberto, com a cena da categoria dele. */
export function StockBanner({ stock, items }: { stock: Stock; items: ComponentItem[] }) {
  const units = items.reduce((sum, item) => sum + item.available, 0);
  const low = items.filter((item) => item.lowStock).length;
  return (
    <section
      aria-label={`Estoque ${stock.name}`}
      className="scene-in flex h-36 items-center justify-between gap-4 overflow-hidden rounded-2xl bg-mat pl-5 text-white sm:h-44 sm:pl-7"
    >
      <div className="min-w-0 py-4">
        <h2 className="text-2xl font-bold break-words sm:text-3xl">{stock.name}</h2>
        <p className="mt-1 text-sm text-white/80 sm:text-base">
          {stock.components} {stock.components === 1 ? 'tipo de peça' : 'tipos de peça'}, {units}{' '}
          {units === 1 ? 'unidade disponível' : 'unidades disponíveis'}
        </p>
        {low > 0 && <p className="mt-1 text-sm font-semibold text-orange-200">{low} para repor</p>}
      </div>
      <StockScene stock={stock.name} className="h-[125%] w-44 shrink-0 sm:mr-8 sm:w-60" />
    </section>
  );
}
