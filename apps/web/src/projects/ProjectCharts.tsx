import { CATEGORIES, formatPrice, formatWeight, type Project, type ProjectItem, totalOf } from '@almox/shared';
import { useState } from 'react';

import { FilterChips } from '../components/FilterChips';
import { Card } from '../components/ui';

const MAX_BARS = 8;

interface Bar {
  name: string;
  value: number;
  detail: string;
}

type Measure = 'weightG' | 'price';
type Grouping = 'item' | 'category';

export function barsOf(items: ProjectItem[], measure: Measure, grouping: Grouping): Bar[] {
  const groups = new Map<string, { value: number; units: number }>();
  for (const item of items) {
    if (item[measure] === null) continue;
    const name = grouping === 'item' ? item.name : item.category ? CATEGORIES[item.category] : 'Fora do estoque';
    const group = groups.get(name) ?? { value: 0, units: 0 };
    group.value += item[measure]! * item.quantity;
    group.units += item.quantity;
    groups.set(name, group);
  }
  const bars = [...groups]
    .map(([name, { value, units }]) => ({ name, value, detail: `${units} unidade(s)` }))
    .filter((bar) => bar.value > 0)
    .sort((a, b) => b.value - a.value);
  if (bars.length <= MAX_BARS) return bars;
  const rest = bars.slice(MAX_BARS - 1);
  return [
    ...bars.slice(0, MAX_BARS - 1),
    { name: `Outros ${rest.length}`, value: rest.reduce((sum, bar) => sum + bar.value, 0), detail: rest.map((bar) => bar.name).join(', ') },
  ];
}

/** Peso contra o limite da categoria: a informação que decide se o robô pode competir */
function LimitMeter({ weight, limit }: { weight: number; limit: number }) {
  const over = weight > limit;
  const share = Math.min(100, (weight / limit) * 100);
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap justify-between gap-x-4 text-sm">
        <span className={over ? 'font-semibold text-red-700 dark:text-red-400' : 'text-zinc-600 dark:text-zinc-400'}>
          {over ? `Passou ${formatWeight(weight - limit)} do limite` : `Sobram ${formatWeight(limit - weight)}`}
        </span>
        <span className="text-zinc-500">limite de {formatWeight(limit)}</span>
      </div>
      <div
        role="meter"
        aria-label="Peso em relação ao limite"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={weight}
        aria-valuetext={`${formatWeight(weight)} de ${formatWeight(limit)}`}
        className="h-3 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
      >
        <div className={`grow-bar h-full rounded-full ${over ? 'bg-red-600' : 'bg-orange-600'}`} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

export function ProjectCharts({ project }: { project: Project }) {
  const [measure, setMeasure] = useState<Measure>('weightG');
  const [grouping, setGrouping] = useState<Grouping>('item');
  const weight = totalOf(project.items, 'weightG');
  const price = totalOf(project.items, 'price');
  const units = project.items.reduce((sum, item) => sum + item.quantity, 0);
  const format = measure === 'weightG' ? formatWeight : formatPrice;
  const bars = barsOf(project.items, measure, grouping);
  const total = bars.reduce((sum, bar) => sum + bar.value, 0);
  const longest = Math.max(...bars.map((bar) => bar.value), 1);
  // Peso avulso não tem preço, e isso é normal: só avisa das peças do estoque
  const unknown = project.items.filter((item) => item.componentId !== null && item[measure] === null);

  return (
    <Card title="Peso e custo">
      <div className="flex flex-col gap-5 p-4">
        <dl className="grid grid-cols-3 gap-3">
          {[
            ['Peso estimado', formatWeight(weight.total)],
            ['Custo das peças', formatPrice(price.total)],
            ['Peças', String(units)],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-xs text-zinc-500">{label}</dt>
              <dd className="font-display text-xl font-bold sm:text-2xl">{value}</dd>
            </div>
          ))}
        </dl>
        {project.weightLimitG !== null && <LimitMeter weight={weight.total} limit={project.weightLimitG} />}

        <div className="flex flex-wrap justify-between gap-2">
          <FilterChips
            label="Medida do gráfico"
            value={measure}
            onChange={setMeasure}
            options={[
              { value: 'weightG', name: 'Peso' },
              { value: 'price', name: 'Custo' },
            ]}
          />
          <FilterChips
            label="Agrupar por"
            value={grouping}
            onChange={setGrouping}
            options={[
              { value: 'item', name: 'Por peça' },
              { value: 'category', name: 'Por categoria' },
            ]}
          />
        </div>

        {bars.length === 0 ? (
          <p className="text-sm text-zinc-500">
            {project.items.length === 0 ? 'Adicione peças para ver o gráfico.' : 'As peças deste projeto ainda não têm essa informação.'}
          </p>
        ) : (
          <ul aria-label={measure === 'weightG' ? 'Peso de cada parte' : 'Custo de cada parte'} className="flex flex-col gap-1">
            {bars.map((bar) => (
              <li
                key={`${measure}-${grouping}-${bar.name}`}
                tabIndex={0}
                className="group relative grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 rounded-md py-1 text-sm outline-none focus-visible:outline-2 focus-visible:outline-orange-500"
              >
                <span className="truncate text-zinc-600 dark:text-zinc-400">{bar.name}</span>
                <span className="h-4">
                  <span
                    className="grow-bar block h-full rounded-r bg-orange-600 group-hover:bg-orange-700 dark:group-hover:bg-orange-500"
                    style={{ width: `${Math.max(1, (bar.value / longest) * 100)}%` }}
                  />
                </span>
                <span className="font-medium tabular-nums">{format(bar.value)}</span>
                <span
                  role="tooltip"
                  className="pointer-events-none absolute top-full left-0 z-10 hidden max-w-full rounded-lg bg-zinc-900 px-3 py-2 text-xs text-white shadow-lg group-hover:block group-focus-visible:block dark:bg-zinc-100 dark:text-zinc-900"
                >
                  <strong className="block">{bar.name}</strong>
                  {format(bar.value)}, {Math.round((bar.value / total) * 100)}% do total. {bar.detail}
                </span>
              </li>
            ))}
          </ul>
        )}
        {unknown.length > 0 && (
          <p className="text-xs text-zinc-500">
            {measure === 'weightG' ? 'Sem peso cadastrado' : 'Sem preço cadastrado'}, então fora da conta:{' '}
            {unknown.map((item) => item.name).join(', ')}. Complete em Componentes.
          </p>
        )}
      </div>
    </Card>
  );
}
