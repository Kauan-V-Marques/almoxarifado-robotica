import { type Column, COLUMN_LABELS, columnKeys, type Layout, type Sheet, textOf } from '../spreadsheet/columns';

const letter = (index: number): string =>
  (index >= 26 ? letter(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));

interface ImportColumnsProps {
  sheets: Sheet[];
  layouts: Record<string, Layout>;
  onChange: (sheet: string, layout: Layout) => void;
}

/** Mostra como cada coluna foi entendida e deixa corrigir. */
export function ImportColumns({ sheets, layouts, onChange }: ImportColumnsProps) {
  return (
    <div className="flex flex-col gap-4">
      {sheets.map(({ sheet, data }) => {
        const layout = layouts[sheet] ?? { headerIndex: -1, columns: {} };
        const width = Math.max(0, ...data.map((row) => row.length));
        const body = data.slice(layout.headerIndex + 1);
        const options = Array.from({ length: width }, (_, index) => {
          const title = layout.headerIndex >= 0 ? textOf(data[layout.headerIndex]![index]) : '';
          const example = textOf(body.find((row) => textOf(row[index]) !== '')?.[index]);
          return { index, text: `${letter(index)}: ${title || 'sem título'}${example ? ` (ex.: ${example.slice(0, 24)})` : ''}` };
        });
        const change = (column: Column, value: string) => {
          const columns = { ...layout.columns };
          if (value === '') delete columns[column];
          else {
            // Uma coluna da planilha serve para uma informação só
            for (const other of columnKeys) if (columns[other] === Number(value)) delete columns[other];
            columns[column] = Number(value);
          }
          onChange(sheet, { ...layout, columns });
        };
        return (
          <fieldset key={sheet} className="grid gap-2 sm:grid-cols-2">
            {sheets.length > 1 && <legend className="mb-1 font-medium">Aba {sheet}</legend>}
            {columnKeys.map((column) => (
              <label key={column} className="flex items-center gap-2">
                <span className="w-28 shrink-0">{COLUMN_LABELS[column]}</span>
                <select
                  aria-label={sheets.length > 1 ? `${COLUMN_LABELS[column]} na aba ${sheet}` : COLUMN_LABELS[column]}
                  className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
                  value={layout.columns[column] ?? ''}
                  onChange={(event) => change(column, event.target.value)}
                >
                  <option value="">Não tem</option>
                  {options.map((option) => (
                    <option key={option.index} value={option.index}>
                      {option.text}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        );
      })}
    </div>
  );
}
