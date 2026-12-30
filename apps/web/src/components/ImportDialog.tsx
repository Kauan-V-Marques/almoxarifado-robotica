import { guessCategory, type ImportRow, type Stock } from '@almox/shared';
import { FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';

import { messageOf } from '../api/errors';
import { useImportComponents, useImportPreview } from '../api/queries';
import { detectLayout, type Layout, type Sheet } from '../spreadsheet/columns';
import { readWorkbook } from '../spreadsheet/files';
import { type Draft, mergeDuplicates, readDrafts, toImportRow } from '../spreadsheet/parse';
import { FilterChips } from './FilterChips';
import { ImportColumns } from './ImportColumns';
import { type FillField, ImportFill } from './ImportFill';
import { type CheckedDraft, ImportTable } from './ImportTable';
import { Button, ErrorMessage, Modal } from './ui';
import { useDebounced } from './useDebounced';

interface Reading {
  sheets: Sheet[];
  skipped: string[];
  layouts: Record<string, Layout>;
  defaultStock: string;
  stockFromSheetName: boolean;
}

const NO_ROWS: ImportRow[] = [];

/**
 * Lê a planilha em qualquer formato, mostra o que entendeu e o que falta, deixa completar na tela e
 * só grava depois da confirmação. A cada mudança a API confere as linhas, sem gravar.
 */
export function ImportDialog({ stocks, stockId, onClose }: { stocks: Stock[]; stockId?: number; onClose: () => void }) {
  const save = useImportComponents();
  const [reading, setReading] = useState<Reading | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  // Linhas da vista "Para completar": guardadas, para uma linha não sumir enquanto a pessoa digita nela
  const [focus, setFocus] = useState<Set<string> | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const stockNames = stocks.map((stock) => stock.name);

  const parsed = useMemo(() => drafts.map((draft) => ({ draft, ...toImportRow(draft) })), [drafts]);
  const valid = useMemo(() => {
    const rows = parsed.flatMap(({ row }) => (row ? [row] : []));
    return rows.length > 0 ? rows : NO_ROWS;
  }, [parsed]);
  const settled = useDebounced(valid, 400);
  const preview = useImportPreview(settled);
  const checked = settled === valid && !preview.isFetching;

  // Sem nenhuma linha válida não há conferência: o resultado anterior não vale mais
  const results = new Map(valid.length > 0 ? preview.data?.rows.map((result) => [result.ref, result]) : []);
  const rows: CheckedDraft[] = parsed.map(({ draft, error }) => {
    if (error) return { ...draft, status: 'error', error };
    const result = results.get(draft.ref);
    return { ...draft, status: result?.action ?? 'checking', error: result?.message };
  });

  const read = (next: Reading) => {
    const found = readDrafts(next.sheets, { ...next, stockNames });
    setReading(next);
    setDrafts(found);
    setFocus(null);
    setFileError(
      found.length > 0 ? null : 'Não encontrei peças nesta planilha. Confira abaixo qual coluna tem o nome da peça.',
    );
  };

  async function chooseFile(file: File | undefined) {
    if (!file) return;
    setDone(null);
    setReading(null);
    setDrafts([]);
    setFileError(null);
    save.reset();
    let workbook: Sheet[];
    try {
      workbook = await readWorkbook(file);
    } catch {
      setFileError('Não consegui abrir este arquivo. Use uma planilha .xlsx; no Excel, "Salvar como" e escolha Pasta de Trabalho do Excel.');
      return;
    }
    const sheets = workbook.filter(({ data }) => data.some((row) => row.some((cell) => cell != null && cell !== '')));
    const layouts: Record<string, Layout> = {};
    for (const { sheet, data } of sheets) {
      const layout = detectLayout(data, stockNames);
      if (layout) layouts[sheet] = layout;
    }
    const defaultStock = (stocks.find((stock) => stock.id === stockId) ?? stocks[0])?.name ?? '';
    const understood = Object.values(layouts);
    read({
      // Se nenhuma aba foi entendida, mostra todas para a pessoa apontar as colunas
      sheets: understood.length > 0 ? sheets.filter(({ sheet }) => layouts[sheet]) : sheets,
      skipped: understood.length > 0 ? sheets.filter(({ sheet }) => !layouts[sheet]).map(({ sheet }) => sheet) : [],
      layouts,
      defaultStock,
      // Várias abas sem coluna de estoque: quase sempre é uma aba por estoque
      stockFromSheetName: understood.length > 1 && understood.every(({ columns }) => columns.stock === undefined),
    });
  }

  const change = (refs: Set<string>, values: Partial<Draft>) =>
    setDrafts((current) => current.map((draft) => (refs.has(draft.ref) ? { ...draft, ...values } : draft)));

  const isNew = (row: CheckedDraft) => row.status !== 'update' && row.status !== 'same';
  const missingIn = (field: FillField) =>
    rows
      .filter((row) =>
        field === 'quantity'
          ? !row.quantity.trim()
          : isNew(row) && (field === 'category' ? !row.category && !guessCategory(row.name) : !row.location.trim()),
      )
      .map((row) => row.ref);
  const missing = { quantity: missingIn('quantity'), category: missingIn('category'), location: missingIn('location') };
  // Local é opcional: não segura a linha em "Para completar"
  const pending = new Set([
    ...rows.filter((row) => row.status === 'error').map((row) => row.ref),
    ...missing.category,
  ]);
  const duplicates = new Map(
    [...results.values()].flatMap((result) => (result.duplicateOf ? [[result.ref, result.duplicateOf] as const] : [])),
  );

  const count = (status: CheckedDraft['status']) => rows.filter((row) => row.status === status).length;
  const ready = rows.filter((row) => row.status === 'create' || row.status === 'update');
  const readyRefs = new Set(ready.map((row) => row.ref));

  const confirm = () =>
    save.mutate(
      { rows: valid.filter((row) => readyRefs.has(row.ref)) },
      {
        onSuccess: (result) => {
          const total = (action: string) => result.rows.filter((row) => row.action === action).length;
          setDone(`Pronto: ${total('create')} peça(s) cadastrada(s) e ${total('update')} atualizada(s).`);
          setReading(null);
          setDrafts([]);
        },
      },
    );

  const error = fileError ?? (preview.error ? messageOf(preview.error) : save.error ? messageOf(save.error) : null);

  return (
    <Modal title="Importar do Excel" onClose={onClose} size="xl">
      <div className="flex flex-col gap-4 text-sm">
        {!reading && (
          <p className="text-zinc-600 dark:text-zinc-400">
            Pode ser a planilha que vocês já usam, em qualquer ordem: eu descubro o que é cada coluna e mostro o que faltar para
            você completar. Peças que já existem são atualizadas, e a quantidade da planilha é o total. Nada é gravado antes de
            você confirmar.
          </p>
        )}
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-400 p-3 font-semibold focus-within:outline-2 focus-within:outline-orange-500 hover:bg-zinc-50 dark:hover:bg-zinc-800">
          <FileSpreadsheet size={18} /> {reading ? 'Escolher outra planilha' : 'Escolher planilha'}
          <input
            type="file"
            accept=".xlsx"
            className="sr-only"
            onChange={(event) => {
              void chooseFile(event.target.files?.[0]);
              event.target.value = ''; // permite escolher o mesmo arquivo depois de corrigir
            }}
          />
        </label>

        {error && <ErrorMessage>{error}</ErrorMessage>}
        {done && (
          <p role="status" className="font-medium text-emerald-700 dark:text-emerald-400">
            {done}
          </p>
        )}

        {reading && (
          <>
            <details open={drafts.length === 0} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <summary className="cursor-pointer font-medium">Como entendi as colunas (abra para corrigir)</summary>
              <p className="my-2 text-xs text-zinc-500">Mudar algo aqui lê a planilha de novo e desfaz o que você completou.</p>
              <ImportColumns
                sheets={reading.sheets}
                layouts={reading.layouts}
                onChange={(sheet, layout) => read({ ...reading, layouts: { ...reading.layouts, [sheet]: layout } })}
              />
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                {reading.sheets.length > 1 && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-4 accent-orange-600"
                      checked={reading.stockFromSheetName}
                      onChange={(event) => read({ ...reading, stockFromSheetName: event.target.checked })}
                    />
                    Cada aba é um estoque
                  </label>
                )}
                {!reading.stockFromSheetName && (
                  <label className="flex items-center gap-2">
                    Linhas sem estoque vão para
                    <select
                      className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
                      value={reading.defaultStock}
                      onChange={(event) => read({ ...reading, defaultStock: event.target.value })}
                    >
                      {stockNames.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </details>

            {rows.length > 0 && (
              <>
                <div role="status" className="flex flex-col gap-1">
                  <p className="font-medium">
                    {checked
                      ? `${count('create')} nova(s) · ${count('update')} para atualizar · ${count('same')} sem mudança · ${count('error')} para corrigir`
                      : 'Conferindo...'}
                  </p>
                  {preview.data && preview.data.newStocks.length > 0 && (
                    <p>Estoques que serão criados: {preview.data.newStocks.join(', ')}</p>
                  )}
                  {reading.skipped.length > 0 && (
                    <p className="text-zinc-500">Abas em que não achei peças: {reading.skipped.join(', ')}</p>
                  )}
                </div>

                {/* Fica na tela durante a conferência: sumir apagaria o que está sendo digitado nele */}
                {(preview.data || valid.length === 0) && <ImportFill missing={missing} onFill={(refs, values) => change(new Set(refs), values)} />}
                {checked && duplicates.size > 0 && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg bg-orange-50 p-3 dark:bg-orange-950/40">
                    <span>{duplicates.size} linha(s) repetem uma peça que já está na planilha.</span>
                    <Button variant="secondary" onClick={() => setDrafts(mergeDuplicates(drafts, duplicates))}>
                      Juntar e somar as quantidades
                    </Button>
                  </div>
                )}

                <FilterChips
                  label="Linhas"
                  value={focus ? 'pending' : 'all'}
                  onChange={(value) => setFocus(value === 'pending' ? pending : null)}
                  options={[
                    { value: 'all', name: `Todas (${rows.length})` },
                    { value: 'pending', name: `Para completar (${pending.size})` },
                  ]}
                />
                <ImportTable
                  key={focus ? 'pending' : 'all'}
                  rows={focus ? rows.filter((row) => focus.has(row.ref)) : rows}
                  stockNames={stockNames}
                  onChange={(ref, values) => change(new Set([ref]), values)}
                  onRemove={(ref) => setDrafts(drafts.filter((draft) => draft.ref !== ref))}
                />
                {checked && count('error') > 0 && (
                  <p className="text-zinc-500">As linhas para corrigir ficam de fora se você importar agora.</p>
                )}
                <Button onClick={confirm} disabled={!checked || save.isPending || ready.length === 0}>
                  {ready.length === 0 && checked ? 'Nada para importar' : `Importar ${ready.length} peça(s)`}
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
