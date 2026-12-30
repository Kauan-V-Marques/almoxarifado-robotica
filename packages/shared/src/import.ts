// Decide o que fazer com cada linha da planilha. Sem banco: a API e a demonstração usam a mesma função.
import { guessCategory } from './guess-category';
import type { ComponentItem, ImportResult, ImportRow } from './index';
import { normalizeName } from './normalize';

export type ImportChange = Pick<
  ComponentItem,
  'name' | 'sku' | 'category' | 'quantity' | 'minQuantity' | 'location' | 'weightG' | 'price' | 'dimensions'
> & {
  /** Peça que já existe; undefined = nova */
  id?: number;
  stock: string;
};

export interface ImportPlan extends ImportResult {
  changes: ImportChange[];
}

export interface ImportContext {
  /** Estoques que a pessoa pode ver, com as peças deles */
  stocks: { id: number; name: string }[];
  components: ComponentItem[];
  /** Existe, mas a pessoa não pode ver: não dá para criar outro com o mesmo nome */
  hiddenStocks: string[];
  allowed: { create: boolean; edit: boolean; manageStocks: boolean };
}

const SKU_LENGTH = 20;

/** "Motor N20 1000 rpm" -> "MOTOR-N20-1000-RPM"; com número no fim se já estiver em uso */
export function skuFromName(name: string, used: (sku: string) => boolean): string {
  const base = normalizeName(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, SKU_LENGTH)
    .padEnd(3, '0');
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : `-${n}`;
    const sku = base.slice(0, SKU_LENGTH - suffix.length) + suffix;
    if (!used(sku)) return sku;
  }
}

export function planImport(rows: ImportRow[], context: ImportContext): ImportPlan {
  const { allowed } = context;
  const plan: ImportPlan = { rows: [], newStocks: [], changes: [] };
  const stockNames = new Map(context.stocks.map((s) => [normalizeName(s.name), s.name]));
  const hidden = new Set(context.hiddenStocks.map(normalizeName));
  const inStock = new Map<string, ComponentItem[]>();
  for (const component of context.components) {
    const key = normalizeName(component.stockName);
    inStock.set(key, [...(inStock.get(key) ?? []), component]);
  }
  // Códigos escritos na planilha também contam como usados, venham antes ou depois
  const skus = new Map<string, Set<string>>();
  for (const [stock, items] of inStock) skus.set(stock, new Set(items.map((c) => c.sku)));
  for (const row of rows) {
    const key = normalizeName(row.stock);
    if (!skus.has(key)) skus.set(key, new Set());
    if (row.sku) skus.get(key)!.add(row.sku);
  }
  const seen = new Map<string, string>();

  for (const row of rows) {
    const stockKey = normalizeName(row.stock);
    const fail = (message: string, duplicateOf?: string) =>
      plan.rows.push({ ref: row.ref, action: 'error', sku: row.sku ?? '', message, duplicateOf });

    if (!stockNames.has(stockKey)) {
      if (hidden.has(stockKey)) {
        fail(`Você não tem acesso ao estoque ${row.stock}.`);
        continue;
      }
      if (!allowed.manageStocks) {
        fail(`O estoque ${row.stock} não existe, e você não tem permissão para criar estoques.`);
        continue;
      }
    }

    const items = inStock.get(stockKey) ?? [];
    const nameKey = normalizeName(row.name);
    const matches = items.filter((c) => (row.sku ? c.sku === row.sku : normalizeName(c.name) === nameKey));
    if (matches.length > 1) {
      fail(`Há ${matches.length} peças chamadas ${row.name} neste estoque. Informe o código.`);
      continue;
    }
    const current = matches[0];

    const identity = `${stockKey}|${current ? current.id : (row.sku ?? nameKey)}`;
    const previous = seen.get(identity);
    if (previous) {
      fail(`Repetida: é a mesma peça de ${previous}. Junte as duas numa linha só.`, previous);
      continue;
    }

    if (current ? !allowed.edit : !allowed.create) {
      fail(`Você não tem permissão para ${current ? 'editar' : 'cadastrar'} componentes.`);
      continue;
    }
    if (current && row.quantity < current.onLoan) {
      fail(`Há ${current.onLoan} unidade(s) emprestada(s); a quantidade não pode ficar abaixo disso.`);
      continue;
    }

    seen.set(identity, row.ref);
    if (!stockNames.has(stockKey)) {
      stockNames.set(stockKey, row.stock);
      plan.newStocks.push(row.stock);
    }
    const used = skus.get(stockKey)!;
    const sku = row.sku ?? current?.sku ?? skuFromName(row.name, (candidate) => used.has(candidate));
    used.add(sku);
    const change: ImportChange = {
      id: current?.id,
      stock: stockNames.get(stockKey)!,
      name: row.name,
      sku,
      category: row.category ?? current?.category ?? guessCategory(row.name) ?? 'eletronica',
      quantity: row.quantity,
      minQuantity: row.minQuantity ?? current?.minQuantity ?? 0,
      location: row.location ?? current?.location ?? 'Não informado',
      weightG: row.weightG ?? current?.weightG ?? null,
      price: row.price ?? current?.price ?? null,
      dimensions: row.dimensions ?? current?.dimensions ?? null,
    };
    const fields = ['name', 'category', 'quantity', 'minQuantity', 'location', 'weightG', 'price', 'dimensions'] as const;
    const same = current !== undefined && fields.every((field) => current[field] === change[field]);
    plan.rows.push({ ref: row.ref, action: same ? 'same' : current ? 'update' : 'create', sku });
    if (!same) plan.changes.push(change);
  }
  return plan;
}
