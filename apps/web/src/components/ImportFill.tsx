import { CATEGORIES, type Category } from '@almox/shared';
import { useState } from 'react';

import type { Draft } from '../spreadsheet/parse';
import { Button } from './ui';

export type FillField = 'quantity' | 'category' | 'location';

const FIELDS: Record<FillField, { label: string; ifEmpty: string }> = {
  quantity: { label: 'Quantidade', ifEmpty: 'Sem quantidade a peça fica de fora.' },
  category: { label: 'Categoria', ifEmpty: 'Se deixar vazio, vira Eletrônica.' },
  location: { label: 'Local', ifEmpty: 'Se deixar vazio, fica "Não informado".' },
};

const inputClass = 'w-44 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900';

function FillRow({ field, refs, onFill }: { field: FillField; refs: string[]; onFill: (value: string) => void }) {
  const [value, setValue] = useState('');
  const { label, ifEmpty } = FIELDS[field];
  const name = `${label} para todas`;
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onFill(value);
      }}
    >
      <span className="w-56">
        <strong>{label}</strong> falta em {refs.length} peça(s)
      </span>
      {field === 'category' ? (
        <select aria-label={name} className={inputClass} value={value} onChange={(event) => setValue(event.target.value)}>
          <option value="">Escolha</option>
          {(Object.entries(CATEGORIES) as [Category, string][]).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      ) : (
        <input
          aria-label={name}
          className={inputClass}
          type={field === 'quantity' ? 'number' : 'text'}
          min={0}
          maxLength={40}
          placeholder={field === 'quantity' ? 'ex.: 1' : 'ex.: Armário 1'}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      )}
      <Button type="submit" variant="secondary" disabled={value.trim() === ''}>
        Preencher todas
      </Button>
      <span className="text-xs text-zinc-500">{ifEmpty}</span>
    </form>
  );
}

interface ImportFillProps {
  /** Linhas em que falta cada informação */
  missing: Record<FillField, string[]>;
  onFill: (refs: string[], change: Partial<Draft>) => void;
}

/** Diz o que falta na planilha e preenche de uma vez; na tabela dá para completar uma por uma. */
export function ImportFill({ missing, onFill }: ImportFillProps) {
  const fields = (Object.keys(FIELDS) as FillField[]).filter((field) => missing[field].length > 0);
  if (fields.length === 0) return null;
  return (
    <section aria-label="Informações que faltam" className="flex flex-col gap-2 rounded-lg bg-orange-50 p-3 dark:bg-orange-950/40">
      <p className="font-medium">Faltam informações. Preencha todas de uma vez aqui, ou uma por uma na tabela.</p>
      {fields.map((field) => (
        <FillRow key={field} field={field} refs={missing[field]} onFill={(value) => onFill(missing[field], { [field]: value })} />
      ))}
    </section>
  );
}
