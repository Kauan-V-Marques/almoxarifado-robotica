import { formatPrice, formatWeight, looseItemSchema, type Project, type ProjectItem } from '@almox/shared';
import { Plus, Search, Trash2, TriangleAlert } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { messageOf } from '../api/errors';
import { useAddItem, useComponents, useRemoveItem, useUpdateItem } from '../api/queries';
import { ComponentPhoto } from '../components/ComponentPhoto';
import { FilterChips } from '../components/FilterChips';
import { showToast } from '../components/toast';
import { Badge, Button, Card, ErrorMessage, Field, Loading, Modal } from '../components/ui';
import { useDebounced } from '../components/useDebounced';

const MAX_RESULTS = 8;

function FromStock({ project, onDone }: { project: Project; onDone: () => void }) {
  const add = useAddItem(project.id);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<number | null>(null);
  const [quantity, setQuantity] = useState('1');
  const { data } = useComponents(useDebounced(search.trim(), 250));
  const used = new Set(project.items.map((item) => item.componentId));
  const options = data?.filter((component) => !used.has(component.id)) ?? [];
  const component = options.find((option) => option.id === chosen);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (chosen) add.mutate({ componentId: chosen, quantity }, { onSuccess: onDone });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="relative">
        <Search className="absolute top-2.5 left-3 text-zinc-400" size={16} />
        <input
          aria-label="Buscar peça no estoque"
          placeholder="Buscar peça no estoque"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>
      {!data && <Loading />}
      {data && options.length === 0 && <p className="text-sm text-zinc-500">Nenhuma peça encontrada fora do projeto.</p>}
      <div role="radiogroup" aria-label="Peça" className="flex max-h-72 flex-col gap-1 overflow-y-auto">
        {options.slice(0, MAX_RESULTS).map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-zinc-200 px-3 py-2 text-sm hover:bg-zinc-50 has-checked:border-orange-500 has-checked:bg-orange-50 dark:border-zinc-800 dark:hover:bg-zinc-800 dark:has-checked:bg-orange-950/40"
          >
            <input
              type="radio"
              name="peca"
              className="accent-orange-600"
              checked={chosen === option.id}
              onChange={() => setChosen(option.id)}
            />
            <ComponentPhoto item={option} className="size-10" />
            <span className="flex-1">
              <span className="block font-medium">{option.name}</span>
              <span className="text-xs text-zinc-500">{option.stockName}</span>
            </span>
            <span className="text-right text-xs text-zinc-500">
              {option.quantity} no estoque
              <span className="block">{option.weightG === null ? 'sem peso' : formatWeight(option.weightG)}</span>
            </span>
          </label>
        ))}
      </div>
      {options.length > MAX_RESULTS && <p className="text-xs text-zinc-500">Há mais {options.length - MAX_RESULTS}. Busque pelo nome.</p>}
      <Field label="Quantas o projeto usa" type="number" min={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      {add.error && <ErrorMessage>{messageOf(add.error)}</ErrorMessage>}
      <Button type="submit" disabled={!component || add.isPending}>
        Adicionar ao projeto
      </Button>
    </form>
  );
}

function LooseWeight({ project, onDone }: { project: Project; onDone: () => void }) {
  const add = useAddItem(project.id);
  const [values, setValues] = useState({ name: '', weightG: '', quantity: '1' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = looseItemSchema.safeParse(values);
    setErrors(Object.fromEntries((result.error?.issues ?? []).map((issue) => [String(issue.path[0]), issue.message])));
    if (result.success) add.mutate(result.data, { onSuccess: onDone });
  };
  const field = (name: keyof typeof values) => ({
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Para o que não está no estoque e pesa: plástico da impressão, parafusos, fios.
      </p>
      <Field label="O que é" placeholder="ex.: Peso plástico" {...field('name')} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Peso estimado (g)" inputMode="decimal" placeholder="ex.: 120" {...field('weightG')} />
        <Field label="Quantidade" type="number" min={1} {...field('quantity')} />
      </div>
      {add.error && <ErrorMessage>{messageOf(add.error)}</ErrorMessage>}
      <Button type="submit" disabled={add.isPending}>
        Adicionar ao projeto
      </Button>
    </form>
  );
}

/** Grava ao sair do campo ou com Enter; valor inválido volta ao que estava */
function QuantityInput({ item, projectId }: { item: ProjectItem; projectId: number }) {
  const update = useUpdateItem(projectId);
  const [value, setValue] = useState(String(item.quantity));
  const save = () => {
    const quantity = Number(value);
    if (!Number.isInteger(quantity) || quantity < 1) setValue(String(item.quantity));
    else if (quantity !== item.quantity) {
      update.mutate({ itemId: item.id, data: { quantity } }, { onError: () => setValue(String(item.quantity)) });
    }
  };
  return (
    <input
      type="number"
      min={1}
      aria-label={`Quantidade de ${item.name}`}
      className="w-20 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-right tabular-nums dark:border-zinc-700 dark:bg-zinc-900"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
    />
  );
}

export function ProjectItems({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const remove = useRemoveItem(project.id);
  const [adding, setAdding] = useState(false);
  const [source, setSource] = useState<'stock' | 'loose'>('stock');
  const close = () => setAdding(false);
  const added = () => {
    showToast('Peça adicionada ao projeto');
    close();
  };

  return (
    <Card
      title="Peças do projeto"
      action={
        canEdit && (
          <Button onClick={() => setAdding(true)}>
            <Plus size={16} /> Adicionar peça
          </Button>
        )
      }
    >
      {remove.error && <ErrorMessage>{messageOf(remove.error)}</ErrorMessage>}
      {project.items.length === 0 ? (
        <p className="p-6 text-sm text-zinc-500">
          Nenhuma peça ainda.{canEdit && ' Adicione as do estoque, como bateria e motores, e o peso do que não está nele, como o plástico.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-100 text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-800/50">
              <tr>
                <th className="px-4 py-2">Peça</th>
                <th className="px-4 py-2 text-right">Quantidade</th>
                <th className="px-4 py-2 text-right">Peso de cada</th>
                <th className="px-4 py-2 text-right">Peso total</th>
                <th className="px-4 py-2 text-right">Custo</th>
                {canEdit && <th className="px-4 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {project.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">
                      {item.name}{' '}
                      {item.missing > 0 && (
                        <Badge tone="red">
                          <TriangleAlert size={12} className="mr-1 self-center" /> {item.missing === 1 ? 'Falta 1' : `Faltam ${item.missing}`}
                        </Badge>
                      )}
                    </p>
                    <p className="text-xs text-zinc-500">{item.stockName ?? 'Fora do estoque, peso estimado'}</p>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {canEdit ? <QuantityInput key={item.quantity} item={item} projectId={project.id} /> : item.quantity}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{item.weightG === null ? '?' : formatWeight(item.weightG)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {item.weightG === null ? '?' : formatWeight(item.weightG * item.quantity)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{item.price === null ? '' : formatPrice(item.price * item.quantity)}</td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        className="px-2"
                        aria-label={`Tirar ${item.name} do projeto`}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(item.id)}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && (
        <Modal title={`Adicionar a ${project.name}`} onClose={close}>
          <div className="flex flex-col gap-4">
            <FilterChips
              label="De onde vem"
              value={source}
              onChange={setSource}
              options={[
                { value: 'stock', name: 'Do estoque' },
                { value: 'loose', name: 'Peso avulso' },
              ]}
            />
            {source === 'stock' ? <FromStock project={project} onDone={added} /> : <LooseWeight project={project} onDone={added} />}
          </div>
        </Modal>
      )}
    </Card>
  );
}
