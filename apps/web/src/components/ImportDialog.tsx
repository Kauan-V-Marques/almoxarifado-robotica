import type { ImportResult, Stock } from '@almox/shared';
import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';

import { messageOf } from '../api/errors';
import { useImportComponents } from '../api/queries';
import { readWorkbook } from '../spreadsheet/files';
import { type ParsedRow, parseSheets, type Sheet } from '../spreadsheet/parse';
import { Badge, Button, ErrorMessage, Modal } from './ui';

type Action = ImportResult['rows'][number]['action'];
interface PreviewRow extends ParsedRow {
  action: Action;
}

const ACTIONS: Record<Action, { label: string; tone: 'green' | 'orange' | 'gray' | 'red' }> = {
  create: { label: 'Nova', tone: 'green' },
  update: { label: 'Atualiza', tone: 'orange' },
  same: { label: 'Sem mudança', tone: 'gray' },
  error: { label: 'Problema', tone: 'red' },
};

/** Lê a planilha, mostra o que vai acontecer com cada linha e só grava depois da confirmação. */
export function ImportDialog({ stocks, stockId, onClose }: { stocks: Stock[]; stockId?: number; onClose: () => void }) {
  const importRows = useImportComponents();
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [defaultStock, setDefaultStock] = useState(
    () => (stocks.find((stock) => stock.id === stockId) ?? stocks[0])?.name ?? '',
  );
  const [stockFromSheetName, setStockFromSheetName] = useState(false);
  const [preview, setPreview] = useState<{ rows: PreviewRow[]; newStocks: string[]; skipped: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function simulate(source: Sheet[], options: { defaultStock: string; stockFromSheetName: boolean }) {
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const { rows, skippedSheets } = parseSheets(source, options);
      if (rows.length === 0) {
        setError('Não encontrei as peças. A planilha precisa de um cabeçalho com pelo menos Nome e Quantidade.');
        return;
      }
      const valid = rows.flatMap((parsed) => (parsed.row ? [parsed.row] : []));
      const result = valid.length > 0 ? await importRows.mutateAsync({ rows: valid, dryRun: true }) : null;
      const planned = result?.rows.values();
      setPreview({
        rows: rows.map((parsed) => {
          if (!parsed.row) return { ...parsed, action: 'error' };
          const { action, message } = planned!.next().value!;
          return { ...parsed, action, error: message };
        }),
        newStocks: result?.newStocks ?? [],
        skipped: skippedSheets,
      });
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  async function chooseFile(file: File | undefined) {
    if (!file) return;
    setDone(null);
    setPreview(null);
    setSheets(null);
    setBusy(true);
    try {
      const workbook = await readWorkbook(file);
      // Várias abas com peças: quase sempre é uma aba por estoque
      const perSheet = parseSheets(workbook, { defaultStock, stockFromSheetName: true });
      const sheetCount = new Set(perSheet.rows.map((row) => row.ref.replace(/, linha \d+$/, ''))).size;
      const fromSheetName = workbook.length > 1 && sheetCount > 1;
      setSheets(workbook);
      setStockFromSheetName(fromSheetName);
      await simulate(workbook, { defaultStock, stockFromSheetName: fromSheetName });
    } catch {
      setError('Não consegui abrir este arquivo. Use uma planilha .xlsx; no Excel, "Salvar como" e escolha Pasta de Trabalho do Excel.');
      setBusy(false);
    }
  }

  const count = (action: Action) => preview?.rows.filter((row) => row.action === action).length ?? 0;
  const toSave = preview?.rows.filter((row) => row.action === 'create' || row.action === 'update') ?? [];

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const result = await importRows.mutateAsync({ rows: toSave.map((row) => row.row!) });
      const total = (action: Action) => result.rows.filter((row) => row.action === action).length;
      setDone(`Pronto: ${total('create')} peça(s) cadastrada(s) e ${total('update')} atualizada(s).`);
      setPreview(null);
      setSheets(null);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Importar do Excel" onClose={onClose} wide>
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-zinc-600 dark:text-zinc-400">
          Escolha uma planilha .xlsx com um cabeçalho que tenha <strong>Nome</strong> e <strong>Quantidade</strong>. Também
          reconheço Código, Categoria, Estoque, Estoque mínimo e Local. Peças que já existem são atualizadas, e a quantidade
          da planilha é o total. Nada é gravado antes de você confirmar.
        </p>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-400 p-4 font-semibold focus-within:outline-2 focus-within:outline-orange-500 hover:bg-zinc-50 dark:hover:bg-zinc-800">
          <FileSpreadsheet size={18} /> {sheets ? 'Escolher outra planilha' : 'Escolher planilha'}
          <input
            type="file"
            accept=".xlsx"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              void chooseFile(event.target.files?.[0]);
              event.target.value = ''; // permite escolher o mesmo arquivo depois de corrigir
            }}
          />
        </label>

        {sheets && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {sheets.length > 1 && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-orange-600"
                  checked={stockFromSheetName}
                  disabled={busy}
                  onChange={(event) => {
                    setStockFromSheetName(event.target.checked);
                    void simulate(sheets, { defaultStock, stockFromSheetName: event.target.checked });
                  }}
                />
                Cada aba é um estoque
              </label>
            )}
            {!stockFromSheetName && (
              <label className="flex items-center gap-2">
                Linhas sem estoque vão para
                <select
                  className="rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
                  value={defaultStock}
                  disabled={busy}
                  onChange={(event) => {
                    setDefaultStock(event.target.value);
                    void simulate(sheets, { defaultStock: event.target.value, stockFromSheetName });
                  }}
                >
                  {stocks.map((stock) => (
                    <option key={stock.id}>{stock.name}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {busy && <p className="text-zinc-500">Conferindo...</p>}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {done && (
          <p role="status" className="font-medium text-emerald-700 dark:text-emerald-400">
            {done}
          </p>
        )}

        {preview && (
          <>
            <div role="status" className="flex flex-col gap-1">
              <p className="font-medium">
                {count('create')} nova(s) · {count('update')} para atualizar · {count('same')} sem mudança · {count('error')} com
                problema
              </p>
              {preview.newStocks.length > 0 && <p>Estoques que serão criados: {preview.newStocks.join(', ')}</p>}
              {preview.skipped.length > 0 && (
                <p className="text-zinc-500">Abas sem Nome e Quantidade, que não serão lidas: {preview.skipped.join(', ')}</p>
              )}
              {count('error') > 0 && (
                <p className="text-zinc-500">As linhas com problema ficam de fora. Corrija na planilha e importe de novo.</p>
              )}
            </div>
            <div className="max-h-72 overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-800">
                  <tr>
                    <th className="px-3 py-2">Linha</th>
                    <th className="px-3 py-2">Peça</th>
                    <th className="px-3 py-2">Estoque</th>
                    <th className="px-3 py-2 text-right">Qtd.</th>
                    <th className="px-3 py-2">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {/* Os problemas primeiro: são o que a pessoa precisa ver */}
                  {[...preview.rows]
                    .sort((a, b) => Number(b.action === 'error') - Number(a.action === 'error'))
                    .map((row) => (
                      <tr key={row.ref}>
                        <td className="px-3 py-2 whitespace-nowrap text-zinc-500">{row.ref}</td>
                        <td className="px-3 py-2">{row.name}</td>
                        <td className="px-3 py-2">{row.stock}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{row.quantity ?? '—'}</td>
                        <td className="px-3 py-2">
                          <Badge tone={ACTIONS[row.action].tone}>{ACTIONS[row.action].label}</Badge>
                          {row.error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{row.error}</p>}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <Button onClick={confirm} disabled={busy || toSave.length === 0}>
              {toSave.length === 0 ? 'Nada para importar' : `Importar ${toSave.length} peça(s)`}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
