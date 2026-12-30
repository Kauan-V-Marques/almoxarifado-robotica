import { CATEGORIES, type ComponentItem } from '@almox/shared';

import type { Sheet } from './columns';

// As bibliotecas do Excel só são baixadas por quem importa ou exporta

export async function readWorkbook(file: File): Promise<Sheet[]> {
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  return readXlsxFile(file);
}

const COLUMNS: { title: string; width: number; value: (item: ComponentItem) => string | number | null }[] = [
  { title: 'Estoque', width: 20, value: (item) => item.stockName },
  { title: 'Nome', width: 36, value: (item) => item.name },
  { title: 'Código (SKU)', width: 22, value: (item) => item.sku },
  { title: 'Categoria', width: 18, value: (item) => CATEGORIES[item.category] },
  { title: 'Quantidade', width: 12, value: (item) => item.quantity },
  { title: 'Estoque mínimo', width: 15, value: (item) => item.minQuantity },
  { title: 'Local', width: 24, value: (item) => item.location },
  { title: 'Peso (g)', width: 10, value: (item) => item.weightG },
  { title: 'Preço (R$)', width: 11, value: (item) => item.price },
  { title: 'Medidas', width: 22, value: (item) => item.dimensions },
  // Só para consulta: a importação ignora estas duas
  { title: 'Disponível', width: 11, value: (item) => item.available },
  { title: 'Emprestado', width: 11, value: (item) => item.onLoan },
];

/** Baixa a lista em .xlsx, no mesmo formato que a importação entende. */
export async function downloadComponents(items: ComponentItem[]): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const today = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD
  await writeXlsxFile(
    [
      COLUMNS.map(({ title }) => ({ value: title, fontWeight: 'bold' as const })),
      ...items.map((item) => COLUMNS.map(({ value }) => value(item))),
    ],
    { sheet: 'Componentes', columns: COLUMNS.map(({ width }) => ({ width })), stickyRowsCount: 1 },
  ).toFile(`almoxarifado-${today}.xlsx`);
}
