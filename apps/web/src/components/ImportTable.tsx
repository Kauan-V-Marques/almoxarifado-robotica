import { CATEGORIES, type Category, guessCategory, type ImportResult } from '@almox/shared';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';

import type { Draft } from '../spreadsheet/parse';
import { Badge, Button } from './ui';

export type Status = ImportResult['rows'][number]['action'] | 'checking';
export interface CheckedDraft extends Draft {
  status: Status;
  error?: string;
}

const STATUS: Record<Status, { label: string; tone: 'green' | 'orange' | 'gray' | 'red' }> = {
  create: { label: 'Nova', tone: 'green' },
  update: { label: 'Atualiza', tone: 'orange' },
  same: { label: 'Sem mudança', tone: 'gray' },
  error: { label: 'Corrigir', tone: 'red' },
  checking: { label: 'Conferindo', tone: 'gray' },
};
/** Campos de texto são pesados: planilhas grandes aparecem aos poucos */
const PAGE = 50;

const field =
  'w-full rounded border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900 aria-invalid:border-red-500 aria-invalid:bg-red-50 dark:aria-invalid:bg-red-950';

interface ImportTableProps {
  rows: CheckedDraft[];
  stockNames: string[];
  onChange: (ref: string, change: Partial<Draft>) => void;
  onRemove: (ref: string) => void;
}

export function ImportTable({ rows, stockNames, onChange, onRemove }: ImportTableProps) {
  const [limit, setLimit] = useState(PAGE);

  return (
    <div className="max-h-96 overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
      <table className="w-full min-w-[76rem] text-left">
        <thead className="sticky top-0 z-10 bg-zinc-100 text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-800">
          <tr>
            <th className="px-2 py-2">Linha</th>
            <th className="px-2 py-2">Peça</th>
            <th className="px-2 py-2">Estoque</th>
            <th className="w-20 px-2 py-2">Qtd.</th>
            <th className="px-2 py-2">Categoria</th>
            <th className="px-2 py-2">Local</th>
            <th className="w-20 px-2 py-2">Peso (g)</th>
            <th className="w-24 px-2 py-2">Preço (R$)</th>
            <th className="w-32 px-2 py-2">Medidas</th>
            <th className="px-2 py-2">Resultado</th>
            <th />
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {rows.slice(0, limit).map((row) => {
            const guess = guessCategory(row.name);
            return (
              <tr key={row.ref}>
                <td className="px-2 py-1.5 whitespace-nowrap text-zinc-500">{row.ref}</td>
                <td className="px-2 py-1.5">
                  <input
                    className={field}
                    aria-label={`Nome: ${row.ref}`}
                    aria-invalid={!row.name.trim() || undefined}
                    value={row.name}
                    onChange={(event) => onChange(row.ref, { name: event.target.value })}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <select
                    className={field}
                    aria-label={`Estoque: ${row.ref}`}
                    value={row.stock}
                    onChange={(event) => onChange(row.ref, { stock: event.target.value })}
                  >
                    {[...new Set([...stockNames, row.stock])].map((name) => (
                      <option key={name} value={name}>
                        {stockNames.includes(name) ? name : `${name} (novo)`}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-1.5">
                  <input
                    className={field}
                    inputMode="numeric"
                    aria-label={`Quantidade: ${row.ref}`}
                    aria-invalid={!row.quantity.trim() || undefined}
                    value={row.quantity}
                    onChange={(event) => onChange(row.ref, { quantity: event.target.value })}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <select
                    className={field}
                    aria-label={`Categoria: ${row.ref}`}
                    value={row.category}
                    onChange={(event) => onChange(row.ref, { category: event.target.value as Category | '' })}
                  >
                    <option value="">
                      {row.status === 'update' || row.status === 'same'
                        ? 'Manter a atual'
                        : guess
                          ? `${CATEGORIES[guess]} (sugerida)`
                          : 'Escolha'}
                    </option>
                    {(Object.entries(CATEGORIES) as [Category, string][]).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-1.5">
                  <input
                    className={field}
                    aria-label={`Local: ${row.ref}`}
                    maxLength={40}
                    placeholder={row.status === 'update' || row.status === 'same' ? 'Manter o atual' : 'Não informado'}
                    value={row.location}
                    onChange={(event) => onChange(row.ref, { location: event.target.value })}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <input
                    className={field}
                    aria-label={`Peso: ${row.ref}`}
                    value={row.weight}
                    onChange={(event) => onChange(row.ref, { weight: event.target.value })}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <input
                    className={field}
                    aria-label={`Preço: ${row.ref}`}
                    value={row.price}
                    onChange={(event) => onChange(row.ref, { price: event.target.value })}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <input
                    className={field}
                    maxLength={60}
                    aria-label={`Medidas: ${row.ref}`}
                    value={row.dimensions}
                    onChange={(event) => onChange(row.ref, { dimensions: event.target.value })}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>
                  {row.error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{row.error}</p>}
                </td>
                <td className="py-1.5 pr-2">
                  <Button
                    variant="ghost"
                    className="px-2"
                    aria-label={`Tirar da importação: ${row.ref}`}
                    title="Tirar da importação"
                    onClick={() => onRemove(row.ref)}
                  >
                    <Trash2 size={16} />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > limit && (
        <div className="p-2 text-center">
          <Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>
            Mostrar mais ({rows.length - limit})
          </Button>
        </div>
      )}
    </div>
  );
}
