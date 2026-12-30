// Descobre o que é cada coluna de uma planilha que não segue modelo nenhum: primeiro pelo título
// (com sinônimos, abreviações e erros de digitação) e, no que sobrar, pelo conteúdo.
import { CATEGORIES, type Category, normalizeName, parsePrice, parseWeight } from '@almox/shared';

export type CellValue = string | number | boolean | Date | null;
export interface Sheet {
  sheet: string;
  data: CellValue[][];
}

export const COLUMN_LABELS = {
  name: 'Nome da peça',
  quantity: 'Quantidade',
  stock: 'Estoque',
  category: 'Categoria',
  sku: 'Código',
  location: 'Local',
  minQuantity: 'Estoque mínimo',
  weight: 'Peso',
  price: 'Preço',
  dimensions: 'Medidas',
} as const;
export type Column = keyof typeof COLUMN_LABELS;
export const columnKeys = Object.keys(COLUMN_LABELS) as Column[];

export interface Layout {
  /** Linha do cabeçalho, ou -1 quando a planilha já começa nas peças */
  headerIndex: number;
  columns: Partial<Record<Column, number>>;
}

/**
 * Palavras de cada coluna. A ordem das colunas decide os títulos com mais de uma: "Código do componente"
 * é código, "Quantidade mínima" é mínimo e "Qtd em estoque" é quantidade.
 */
const TITLES: [Column | 'ignore', string[]][] = [
  ['ignore', ['peso total', 'preco total', 'valor total', 'custo total', 'data', 'link', 'url', 'site', 'fornecedor', 'loja', 'marca', 'fabricante', 'obs', 'observacao', 'observacoes', 'responsavel', 'disponivel', 'emprestado', 'comprar', 'falta', 'faltando', 'foto', 'imagem', 'status']],
  ['weight', ['peso', 'massa', 'gramas']],
  ['price', ['preco', 'valor', 'custo']],
  ['dimensions', ['medida', 'medidas', 'dimensao', 'dimensoes', 'tamanho']],
  ['minQuantity', ['minimo', 'minima', 'min']],
  ['sku', ['codigo', 'cod', 'sku', 'referencia', 'ref', 'patrimonio', 'part number', 'pn']],
  ['category', ['categoria', 'tipo', 'classe', 'grupo', 'familia']],
  ['location', ['local', 'localizacao', 'lugar', 'onde', 'guardado', 'gaveta', 'armario', 'prateleira', 'caixa', 'posicao', 'endereco']],
  ['quantity', ['quantidade', 'qtd', 'qtde', 'qnt', 'qntd', 'qtdade', 'quant', 'unidades', 'total', 'saldo', 'numero de pecas']],
  ['stock', ['estoque', 'area', 'setor', 'equipe', 'divisao', 'modalidade', 'projeto', 'almoxarifado']],
  ['name', ['nome', 'componente', 'peca', 'item', 'produto', 'material', 'descricao', 'modelo', 'equipamento', 'ferramenta']],
];
/** Título longo demais é frase, e não título */
const MAX_TITLE_WORDS = 5;
const HEADER_SEARCH_ROWS = 20;
const SAMPLE_ROWS = 200;

export const textOf = (cell: CellValue | undefined) =>
  cell == null ? '' : cell instanceof Date ? cell.toLocaleDateString('pt-BR') : String(cell).trim().replace(/\s+/g, ' ');

/** Quantas letras é preciso trocar, tirar ou pôr para ir de uma palavra à outra */
function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length]!;
}

/** "componhente" e "quantidades" servem; palavras curtas precisam ser iguais */
function sameWord(word: string, expected: string): boolean {
  if (word === expected || word === `${expected}s` || word === `${expected}es`) return true;
  const tolerance = expected.length >= 8 ? 2 : expected.length >= 6 ? 1 : 0;
  return tolerance > 0 && Math.abs(word.length - expected.length) <= tolerance && distance(word, expected) <= tolerance;
}

const wordsOf = (text: string) => normalizeName(text).split(/[^a-z0-9]+/).filter(Boolean);

export function classifyTitle(title: string): Column | 'ignore' | null {
  const words = wordsOf(title);
  if (words.length === 0 || words.length > MAX_TITLE_WORDS) return null;
  const has = (expected: string) => {
    const parts = expected.split(' ');
    return words.some((_, start) => parts.every((part, i) => words[start + i] !== undefined && sameWord(words[start + i]!, part)));
  };
  return TITLES.find(([, titles]) => titles.some(has))?.[0] ?? null;
}

/** 12, "12", "12 un", "x12" e "1.200" viram número; vazio e texto, null */
export function toNumber(cell: CellValue | undefined): number | null {
  if (typeof cell === 'number') return cell;
  const match =
    /^x?\s*(-?\d{1,3}(?:\.\d{3})+|-?\d+)(,\d+)?\s*(x|un|und|unid|unidade|unidades|pc|pcs|pç|pçs|peças?|kits?|pares?|par)?\.?$/i.exec(
      textOf(cell),
    );
  return match ? Number(match[1]!.replaceAll('.', '') + (match[2]?.replace(',', '.') ?? '')) : null;
}

/** Em gramas. `unit` vale para o número sozinho e vem do título: "Peso (kg)" */
export function toWeight(cell: CellValue | undefined, unit = 'g'): number | null {
  if (typeof cell === 'number') return parseWeight(`${cell.toFixed(4).replace('.', ',')} ${unit}`);
  const text = textOf(cell);
  return parseWeight(/\d$/.test(text) ? `${text} ${unit}` : text);
}

export const toPrice = (cell: CellValue | undefined) =>
  typeof cell === 'number' ? Math.round(cell * 100) / 100 : parsePrice(textOf(cell));

const categories = new Map<string, Category>(
  (Object.entries(CATEGORIES) as [Category, string][]).flatMap(([key, label]): [string, Category][] => [
    [key, key],
    [normalizeName(label), key],
  ]),
);

/** Aceita "Sensor", "sensores", "Motores"...; o que não reconhece fica sem categoria */
export function toCategory(cell: CellValue | undefined): Category | undefined {
  const text = normalizeName(textOf(cell));
  return categories.get(text) ?? categories.get(text.replace(/(es|s)$/, ''));
}

const PLACE = /^(gaveta|armario|caixa|prateleira|bancada|sala|estante|maleta|mesa|organizador)\b|^[a-z]{1,2}[- ]?\d{1,2}$/;
const CODE = /^(?=.*\d)[a-z0-9][a-z0-9._/-]{2,19}$/i;

/** O que os valores de uma coluna parecem ser */
function profile(data: CellValue[][], position: number, stockNames: Set<string>) {
  const cells = data.slice(0, SAMPLE_ROWS).map((row) => row[position]).filter((cell) => textOf(cell) !== '');
  const share = (test: (cell: CellValue | undefined) => boolean) =>
    cells.length === 0 ? 0 : cells.filter(test).length / cells.length;
  const numbers = cells.map(toNumber);
  const texts = cells.map((cell) => normalizeName(textOf(cell)));
  return {
    filled: cells.length,
    number: share((cell) => toNumber(cell) !== null),
    integer: share((cell) => Number.isInteger(toNumber(cell))),
    weight: share((cell) => toWeight(cell) !== null),
    price: share((cell) => toPrice(cell) !== null),
    // 1, 2, 3...: é o número da linha, e não uma quantidade
    sequence: cells.length >= 3 && numbers.every((n, i) => i === 0 || n === numbers[i - 1]! + 1),
    stock: share((cell) => stockNames.has(normalizeName(textOf(cell)))),
    category: share((cell) => toCategory(cell) !== undefined),
    place: texts.filter((text) => PLACE.test(text)).length / Math.max(texts.length, 1),
    code: share((cell) => CODE.test(textOf(cell)) && toNumber(cell) === null),
    distinct: new Set(texts).size / Math.max(texts.length, 1),
    letters: texts.reduce((sum, text) => sum + text.replace(/[^a-z]/g, '').length, 0) / Math.max(texts.length, 1),
  };
}

/** Título na linha com mais títulos conhecidos; uma célula sozinha é o nome da planilha */
function findHeader(data: CellValue[][]): number {
  let best = { index: -1, score: 0 };
  data.slice(0, HEADER_SEARCH_ROWS).forEach((row, index) => {
    if (row.filter((cell) => textOf(cell) !== '').length < 2) return;
    // Número em cabeçalho só como texto ("Prateleira 2"): uma célula numérica indica linha de peça
    if (row.some((cell) => typeof cell === 'number')) return;
    const found = new Set(row.map((cell) => classifyTitle(textOf(cell))));
    found.delete(null);
    const score = found.size + (found.has('name') ? 0.5 : 0);
    if (found.size >= 2 && score > best.score) best = { index, score };
  });
  return best.index;
}

export function detectLayout(data: CellValue[][], stockNames: string[]): Layout | null {
  const known = new Set(stockNames.map(normalizeName));
  const headerIndex = findHeader(data);
  const body = data.slice(headerIndex + 1);
  const width = Math.max(0, ...data.map((row) => row.length));
  const profiles = Array.from({ length: width }, (_, position) => profile(body, position, known));
  const titles = Array.from({ length: width }, (_, position) =>
    headerIndex < 0 ? null : classifyTitle(textOf(data[headerIndex]![position])),
  );
  const columns: Layout['columns'] = {};
  const free = new Set(profiles.keys());
  for (const [position, title] of titles.entries()) if (title === 'ignore') free.delete(position);
  const take = (column: Column, position: number) => {
    columns[column] = position;
    free.delete(position);
  };

  // 1) Pelo título, conferindo o conteúdo: "Item" com 1, 2, 3 não é nome, e "Estoque" com números é quantidade
  const fits: Partial<Record<Column, (position: number) => boolean>> = {
    name: (position) => profiles[position]!.number < 0.5,
    quantity: (position) => profiles[position]!.filled === 0 || (profiles[position]!.number >= 0.5 && !profiles[position]!.sequence),
    stock: (position) => profiles[position]!.number < 0.5,
    weight: (position) => profiles[position]!.weight >= 0.5,
    // "Valor" numa lista de resistores é 10k, e não dinheiro
    price: (position) => profiles[position]!.price >= 0.5,
  };
  for (const column of columnKeys) {
    const position = titles.findIndex((title, i) => title === column && free.has(i) && (fits[column]?.(i) ?? true));
    if (position >= 0) take(column, position);
  }
  // Uma coluna com título de peso ou preço nunca é o nome nem a quantidade
  for (const [position, title] of titles.entries()) if (title === 'weight' || title === 'price') free.delete(position);
  // Título de quantidade com quase nada preenchido ainda é a quantidade
  if (columns.quantity === undefined) {
    const position = titles.findIndex((title, i) => title === 'quantity' && free.has(i) && !profiles[i]!.sequence);
    if (position >= 0) take('quantity', position);
  }

  // 2) Pelo conteúdo, da pista mais forte para a mais fraca
  const pick = (column: Column, score: (p: (typeof profiles)[number]) => number) => {
    if (columns[column] !== undefined) return;
    const best = [...free]
      .map((position) => ({ position, score: profiles[position]!.filled === 0 ? 0 : score(profiles[position]!) }))
      .sort((a, b) => b.score - a.score)[0];
    if (best && best.score > 0) take(column, best.position);
  };
  pick('stock', (p) => (p.stock >= 0.6 ? p.stock : 0));
  pick('category', (p) => (p.category >= 0.6 ? p.category : 0));
  pick('location', (p) => (p.place >= 0.6 ? p.place : 0));
  pick('name', (p) => (p.number < 0.5 && p.letters >= 3 ? p.letters * p.distinct : 0));
  pick('quantity', (p) => (p.integer >= 0.8 && !p.sequence ? p.integer : 0));
  pick('sku', (p) => (p.code >= 0.8 && p.distinct >= 0.9 ? p.code : 0));

  return columns.name === undefined ? null : { headerIndex, columns };
}
