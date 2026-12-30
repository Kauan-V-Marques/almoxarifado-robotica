import type { Stock } from '@almox/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { messageOf } from '../api/errors';
import { useDeleteStock, useSaveStock } from '../api/queries';
import { Button, ErrorMessage, Field, Modal } from './ui';

/** Capitão: criar, renomear e excluir estoques. */
export function StocksDialog({ stocks, onClose }: { stocks: Stock[]; onClose: () => void }) {
  const save = useSaveStock();
  const remove = useDeleteStock();
  const [editing, setEditing] = useState<Stock | null>(null);
  const [name, setName] = useState('');
  const error = save.error ?? remove.error;

  const reset = () => {
    setEditing(null);
    setName('');
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    remove.reset();
    save.mutate({ id: editing?.id, data: { name } }, { onSuccess: reset });
  };

  return (
    <Modal title="Estoques" onClose={onClose}>
      <ul className="mb-4 max-h-72 divide-y divide-zinc-200 overflow-y-auto dark:divide-zinc-800">
        {stocks.map((stock) => (
          <li key={stock.id} className="flex items-center justify-between gap-2 py-1 text-sm">
            <span>
              {stock.name} <span className="text-zinc-500">({stock.components})</span>
            </span>
            <span className="flex">
              <Button
                variant="ghost"
                aria-label={`Renomear ${stock.name}`}
                onClick={() => {
                  save.reset();
                  setEditing(stock);
                  setName(stock.name);
                }}
              >
                <Pencil size={16} />
              </Button>
              <Button
                variant="ghost"
                aria-label={`Excluir ${stock.name}`}
                title={stock.components > 0 ? 'Só dá para excluir um estoque vazio' : undefined}
                disabled={stock.components > 0 || remove.isPending}
                onClick={() => {
                  save.reset();
                  if (editing?.id === stock.id) reset();
                  remove.mutate(stock.id);
                }}
              >
                <Trash2 size={16} />
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <Field
          label={editing ? `Novo nome de ${editing.name}` : 'Novo estoque'}
          value={name}
          minLength={2}
          maxLength={40}
          required
          onChange={(event) => setName(event.target.value)}
        />
        {error && <ErrorMessage>{messageOf(error)}</ErrorMessage>}
        <div className="flex gap-2">
          <Button type="submit" disabled={save.isPending} className="flex-1">
            {editing ? 'Salvar nome' : 'Criar estoque'}
          </Button>
          {editing && (
            <Button variant="secondary" onClick={reset}>
              Cancelar
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
