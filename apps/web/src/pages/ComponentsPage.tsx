import {
  CATEGORIES,
  type Category,
  type ComponentInput,
  type ComponentItem,
  componentSchema,
  formatPrice,
  formatWeight,
  type LoanInput,
  loanSchema,
  type Stock,
} from '@almox/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Boxes, Download, Pencil, Plus, Search, Upload } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import type { z } from 'zod';

import { ApiRequestError } from '../api/client';
import { messageOf } from '../api/errors';
import { useBorrow, useComponents, usePhoto, useSaveComponent, useSavePhoto, useStocks } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { ComponentPhoto, FullPhoto } from '../components/ComponentPhoto';
import { FilterChips } from '../components/FilterChips';
import { ImportDialog } from '../components/ImportDialog';
import { PhotoField } from '../components/PhotoField';
import { showToast } from '../components/toast';
import { StockBanner } from '../components/StockBanner';
import { StocksDialog } from '../components/StocksDialog';
import { Badge, Button, Card, ErrorMessage, Field, Loading, Modal } from '../components/ui';
import { useDebounced } from '../components/useDebounced';
import { downloadComponents } from '../spreadsheet/files';

const categoryEntries = Object.entries(CATEGORIES) as [Category, string][];
const selectClass =
  'rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';

/** Dá para ver bem a peça, e a foto fica com uns 100 KB */
const PHOTO_SIDE = 1000;

interface ComponentFormProps {
  item?: ComponentItem;
  stocks: Stock[];
  /** Estoque que já vem escolhido numa peça nova (o que está aberto na tela) */
  stockId?: number;
  onDone: () => void;
}

/** O campo mostra "12,5", como a pessoa digita */
const comma = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

function ComponentForm({ item, stocks, stockId, onDone }: ComponentFormProps) {
  const save = useSaveComponent();
  const savePhoto = useSavePhoto();
  const { data: currentPhoto } = usePhoto(item?.id ?? 0, item?.photoId ?? null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [removed, setRemoved] = useState(false);
  // Já cadastrada, mas a foto falhou: tentar de novo não pode cadastrar outra
  const [savedId, setSavedId] = useState(item?.id);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ComponentInput, unknown, z.output<typeof componentSchema>>({
    resolver: zodResolver(componentSchema),
    defaultValues: item ? { ...item, weightG: comma(item.weightG), price: comma(item.price) } : { stockId: stockId ?? stocks[0]?.id, category: 'sensor', quantity: 1, minQuantity: 0 },
  });

  const onSubmit = handleSubmit(async (data) => {
    try {
      const saved = await save.mutateAsync({ id: savedId, data });
      setSavedId(saved.id);
      if (photo) await savePhoto.mutateAsync({ id: saved.id, photo });
      else if (removed) await savePhoto.mutateAsync({ id: saved.id, photo: null });
      showToast(item ? 'Componente salvo' : 'Componente cadastrado');
      onDone();
    } catch {
      // a mensagem da API aparece pelo save.error ou savePhoto.error
    }
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <PhotoField
        label="Foto da peça (opcional)"
        photo={photo ?? (removed ? null : (currentPhoto ?? null))}
        maxSide={PHOTO_SIDE}
        onChange={setPhoto}
      />
      {(photo ?? (!removed && item?.photoId)) && (
        <button
          type="button"
          className="-mt-1 self-start text-xs font-medium text-zinc-600 underline underline-offset-2 dark:text-zinc-400"
          onClick={() => {
            setPhoto(null);
            setRemoved(true);
          }}
        >
          Tirar a foto
        </button>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="estoque" className="text-sm font-medium">
          Estoque
        </label>
        <select id="estoque" className={selectClass} {...register('stockId')}>
          {stocks.map((stock) => (
            <option key={stock.id} value={stock.id}>
              {stock.name}
            </option>
          ))}
        </select>
        {errors.stockId && <p className="text-xs text-red-600 dark:text-red-400">Escolha um estoque</p>}
      </div>
      <Field label="Nome" error={errors.name?.message} {...register('name')} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Código (SKU)" error={errors.sku?.message} {...register('sku')} />
        <div className="flex flex-col gap-1">
          <label htmlFor="categoria" className="text-sm font-medium">
            Categoria
          </label>
          <select id="categoria" className={selectClass} {...register('category')}>
            {categoryEntries.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Field label="Quantidade" type="number" error={errors.quantity?.message} {...register('quantity')} />
        <Field label="Estoque mínimo" type="number" error={errors.minQuantity?.message} {...register('minQuantity')} />
      </div>
      <Field label="Onde fica guardado" error={errors.location?.message} {...register('location')} />
      <fieldset className="grid grid-cols-2 gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <legend className="pr-2 text-xs text-zinc-500">Opcional, de uma unidade</legend>
        <Field label="Peso (g)" inputMode="decimal" placeholder="ex.: 12,5" error={errors.weightG?.message} {...register('weightG')} />
        <Field label="Preço (R$)" inputMode="decimal" placeholder="ex.: 39,90" error={errors.price?.message} {...register('price')} />
        <div className="col-span-2">
          <Field label="Medidas" placeholder="ex.: 40 x 20 x 12 mm" error={errors.dimensions?.message} {...register('dimensions')} />
        </div>
      </fieldset>
      {save.error && <ErrorMessage>{(save.error as ApiRequestError).message}</ErrorMessage>}
      {savePhoto.error && <ErrorMessage>A peça foi salva, mas a foto não. {messageOf(savePhoto.error)}</ErrorMessage>}
      <Button type="submit" disabled={isSubmitting}>
        Salvar
      </Button>
    </form>
  );
}

function BorrowForm({ item, onDone }: { item: ComponentItem; onDone: () => void }) {
  const borrow = useBorrow();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoanInput, unknown, z.output<typeof loanSchema>>({
    resolver: zodResolver(loanSchema),
    defaultValues: { componentId: item.id, quantity: 1, days: 7, purpose: '' },
  });

  const onSubmit = handleSubmit(async (data) => {
    try {
      const loan = await borrow.mutateAsync(data);
      showToast(`Emprestado: ${loan.quantity} ${loan.component.name}`, 'borrow');
      onDone();
    } catch {
      // a mensagem da API aparece pelo borrow.error
    }
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {item.photoId !== null && <ComponentPhoto item={item} className="h-40 w-full" />}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {item.available} unidade(s) disponível(is) · guardado em {item.location} ({item.stockName})
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Quantidade"
          type="number"
          min={1}
          max={item.available}
          error={errors.quantity?.message}
          {...register('quantity')}
        />
        <Field label="Prazo (dias)" type="number" min={1} max={60} error={errors.days?.message} {...register('days')} />
      </div>
      <Field label="Para que vai usar?" error={errors.purpose?.message} {...register('purpose')} />
      {borrow.error && <ErrorMessage>{(borrow.error as ApiRequestError).message}</ErrorMessage>}
      <Button type="submit" disabled={isSubmitting}>
        Confirmar empréstimo
      </Button>
    </form>
  );
}

type Dialog =
  | { kind: 'stocks' }
  | { kind: 'import' }
  | { kind: 'new' }
  | { kind: 'edit'; item: ComponentItem }
  | { kind: 'borrow'; item: ComponentItem }
  | { kind: 'photo'; item: ComponentItem }
  | null;

export function ComponentsPage() {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  // No endereço, para a gaveta do painel abrir o estoque certo e o link poder ser mandado a alguém
  const [params, setParams] = useSearchParams();
  const stockId = Number(params.get('estoque')) || null;
  const setStockId = (id: number | null) => setParams(id ? { estoque: String(id) } : {}, { replace: true });
  const [dialog, setDialog] = useState<Dialog>(null);
  const { data, isLoading, error, isPlaceholderData } = useComponents(useDebounced(search.trim(), 250), category, stockId);
  const { data: stocks = [], isSuccess: stocksLoaded } = useStocks();
  const openStock = stocks.find((stock) => stock.id === stockId);
  const close = () => setDialog(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportList = () => {
    setExportError(null);
    downloadComponents(data ?? []).catch((failure: unknown) => setExportError(messageOf(failure)));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Componentes</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={exportList} disabled={!data || data.length === 0} title="Baixa a lista que está na tela">
            <Download size={16} /> Exportar Excel
          </Button>
          {(can('createComponents') || can('editComponents')) && (
            <Button variant="secondary" onClick={() => setDialog({ kind: 'import' })} disabled={stocks.length === 0}>
              <Upload size={16} /> Importar Excel
            </Button>
          )}
          {can('manageStocks') && (
            <Button variant="secondary" onClick={() => setDialog({ kind: 'stocks' })}>
              <Boxes size={16} /> Estoques
            </Button>
          )}
          {can('createComponents') && (
            <Button onClick={() => setDialog({ kind: 'new' })} disabled={stocks.length === 0}>
              <Plus size={16} /> Novo componente
            </Button>
          )}
        </div>
      </div>

      {exportError && <ErrorMessage>{exportError}</ErrorMessage>}

      <FilterChips
        label="Estoque"
        value={stockId}
        onChange={setStockId}
        options={[{ value: null, name: 'Todos' }, ...stocks.map(({ id, name }) => ({ value: id, name }))]}
      />

      {/* Com busca ou categoria a lista é só uma parte do estoque, e a contagem não valeria */}
      {openStock && data && !isPlaceholderData && !search && !category && <StockBanner key={openStock.id} stock={openStock} items={data} />}

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-2.5 left-3 text-zinc-400" size={16} />
          <input
            aria-label="Buscar por nome, código ou local"
            placeholder="Buscar por nome, código ou local"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={`${selectClass} w-full pl-9`}
          />
        </div>
        <select
          aria-label="Filtrar por categoria"
          value={category}
          onChange={(event) => setCategory(event.target.value as Category | '')}
          className={selectClass}
        >
          <option value="">Todas as categorias</option>
          {categoryEntries.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <Card>
        {isLoading && <Loading />}
        {error && <ErrorMessage>Não foi possível carregar os componentes.</ErrorMessage>}
        {data && data.length === 0 && (
          <p className="p-6 text-sm text-zinc-500">
            {stocksLoaded && stocks.length === 0 && !can('viewAllStocks')
              ? 'Você ainda não está em nenhuma categoria. Peça a um capitão para incluir você.'
              : 'Nenhum componente encontrado.'}
          </p>
        )}
        {data && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="stack-table w-full text-left text-sm">
              <thead className="bg-zinc-100 text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-800/50">
                <tr>
                  <th className="px-4 py-2">Componente</th>
                  <th className="px-4 py-2">Estoque</th>
                  <th className="px-4 py-2">Local</th>
                  <th className="px-4 py-2 text-right">Disponível</th>
                  <th className="px-4 py-2 text-right">Emprestado</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {data.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                    <td data-wide className="min-w-64 px-4 py-3">
                      <div className="flex items-center gap-3">
                        {item.photoId === null ? (
                          <ComponentPhoto item={item} />
                        ) : (
                          <button
                            aria-label={`Ver a foto de ${item.name}`}
                            className="cursor-zoom-in rounded-md transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
                            onClick={() => setDialog({ kind: 'photo', item })}
                          >
                            <ComponentPhoto item={item} />
                          </button>
                        )}
                        <div>
                          <p className="font-semibold">{item.name}</p>
                          <p className="flex flex-wrap gap-x-3 text-xs text-zinc-500">
                            <span>{item.sku}</span>
                            {item.weightG !== null && <span>{formatWeight(item.weightG)}</span>}
                            {item.price !== null && <span>{formatPrice(item.price)}</span>}
                            {item.dimensions && <span>{item.dimensions}</span>}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Estoque" className="px-4 py-3">
                      <p>{item.stockName}</p>
                      <p className="text-xs text-zinc-500">{CATEGORIES[item.category]}</p>
                    </td>
                    <td data-label="Local" className="px-4 py-3">{item.location}</td>
                    <td data-label="Disponível" className="px-4 py-3 text-right tabular-nums">
                      {item.lowStock && <Badge tone="orange">Repor</Badge>} {item.available}/{item.quantity}
                      <span aria-hidden="true" className="mt-1.5 block h-1 w-24 sm:ml-auto overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                        <span
                          className={`grow-bar block h-full rounded-full ${item.lowStock ? 'bg-orange-500' : 'bg-emerald-600'}`}
                          style={{ width: `${item.quantity === 0 ? 0 : (item.available / item.quantity) * 100}%` }}
                        />
                      </span>
                    </td>
                    <td data-label="Emprestado" className="px-4 py-3 text-right tabular-nums">{item.onLoan}</td>
                    <td data-wide className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {can('borrow') && (
                          <Button
                            variant="secondary"
                            className="max-sm:flex-1"
                            disabled={item.available === 0}
                            onClick={() => setDialog({ kind: 'borrow', item })}
                          >
                            Pegar emprestado
                          </Button>
                        )}
                        {can('editComponents') && (
                          <Button
                            variant="ghost"
                            aria-label={`Editar ${item.name}`}
                            onClick={() => setDialog({ kind: 'edit', item })}
                          >
                            <Pencil size={16} />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {dialog?.kind === 'stocks' && (
        <StocksDialog
          stocks={stocks}
          onClose={() => {
            // O estoque aberto pode ter sido excluído
            if (!stocks.some((stock) => stock.id === stockId)) setStockId(null);
            close();
          }}
        />
      )}
      {dialog?.kind === 'import' && <ImportDialog stocks={stocks} stockId={stockId ?? undefined} onClose={close} />}
      {dialog?.kind === 'new' && (
        <Modal title="Novo componente" onClose={close}>
          <ComponentForm stocks={stocks} stockId={stockId ?? undefined} onDone={close} />
        </Modal>
      )}
      {dialog?.kind === 'edit' && (
        <Modal title={`Editar ${dialog.item.name}`} onClose={close}>
          <ComponentForm item={dialog.item} stocks={stocks} onDone={close} />
        </Modal>
      )}
      {dialog?.kind === 'photo' && (
        <Modal title={dialog.item.name} onClose={close}>
          <FullPhoto item={dialog.item} />
        </Modal>
      )}
      {dialog?.kind === 'borrow' && (
        <Modal title={`Pegar ${dialog.item.name}`} onClose={close}>
          <BorrowForm item={dialog.item} onDone={close} />
        </Modal>
      )}
    </div>
  );
}
