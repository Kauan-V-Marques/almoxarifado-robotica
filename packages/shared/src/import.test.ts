import { describe, expect, it } from 'vitest';

import { type ComponentItem, guessCategory, type ImportContext, type ImportRow, planImport, skuFromName } from './index';

const part = (over: Partial<ComponentItem>): ComponentItem => ({
  id: 1,
  stockId: 1,
  stockName: 'Sumô',
  name: 'Motor N20',
  sku: 'MOT-N20',
  category: 'motor',
  quantity: 10,
  minQuantity: 2,
  location: 'B2',
  weightG: 10,
  price: null,
  dimensions: null,
  photoId: null,
  onLoan: 4,
  available: 6,
  lowStock: false,
  ...over,
});
const row = (over: Partial<ImportRow>): ImportRow => ({ ref: 'Linha 2', stock: 'Sumô', name: 'Motor N20', quantity: 10, ...over });
const context = (over: Partial<ImportContext> = {}): ImportContext => ({
  stocks: [{ id: 1, name: 'Sumô' }],
  components: [part({})],
  hiddenStocks: ['Combate'],
  allowed: { create: true, edit: true, manageStocks: true },
  ...over,
});
const plan = (rows: Partial<ImportRow>[], over?: Partial<ImportContext>) =>
  planImport(rows.map((r, i) => row({ ref: `Linha ${i + 2}`, ...r })), context(over));

describe('planImport', () => {
  it('reconhece a peça pelo nome, sem ligar para acento e maiúsculas, e mantém o que a planilha não diz', () => {
    const { rows, changes } = plan([{ stock: 'SUMO', name: 'motor  n20', quantity: 12 }]);
    expect(rows[0]).toMatchObject({ action: 'update', sku: 'MOT-N20' });
    expect(changes).toEqual([
      { id: 1, stock: 'Sumô', name: 'motor  n20', sku: 'MOT-N20', category: 'motor', quantity: 12, minQuantity: 2, location: 'B2', weightG: 10, price: null, dimensions: null },
    ]);
  });

  it('peça igual não muda nada; código tem preferência sobre o nome', () => {
    expect(plan([{}])).toMatchObject({ changes: [], rows: [{ action: 'same' }] });
    expect(plan([{ sku: 'MOT-N20', name: 'Motor novo' }]).changes[0]).toMatchObject({ id: 1, name: 'Motor novo' });
  });

  it('peça nova ganha código e padrões, sem repetir códigos já usados ou escritos na planilha', () => {
    const { rows, newStocks, changes } = plan([
      { name: 'Mot N20' },
      { name: 'Roda', stock: 'Drone' },
      { name: 'Roda!', stock: 'drone' },
      { name: 'Outra', stock: 'Drone', sku: 'RODA-2' },
    ]);
    expect(rows.map((r) => r.sku)).toEqual(['MOT-N20-2', 'RODA', 'RODA-3', 'RODA-2']);
    expect(newStocks).toEqual(['Drone']);
    expect(changes[1]).toMatchObject({ stock: 'Drone', category: 'mecanica', minQuantity: 0, location: 'Não informado' });
  });

  it.each<[string, Partial<ImportRow>[], Partial<ImportContext>, RegExp]>([
    ['quantidade abaixo do emprestado', [{ quantity: 3 }], {}, /4 unidade/],
    ['estoque que a pessoa não vê', [{ stock: 'combate' }], {}, /não tem acesso/],
    ['estoque novo sem permissão', [{ stock: 'Drone' }], { allowed: { create: true, edit: true, manageStocks: false } }, /não existe/],
    ['peça nova sem permissão', [{ name: 'Roda' }], { allowed: { create: false, edit: true, manageStocks: true } }, /cadastrar/],
    ['edição sem permissão', [{}], { allowed: { create: true, edit: false, manageStocks: true } }, /editar/],
    ['nome que serve para duas peças', [{}], { components: [part({}), part({ id: 2, sku: 'X' })] }, /Informe o código/],
    ['mesma peça duas vezes', [{ name: 'Roda' }, { name: 'roda' }], {}, /mesma peça de Linha 2/],
  ])('recusa %s', (_case, rows, over, message) => {
    const result = plan(rows, over);
    expect(result.rows.at(-1)).toMatchObject({ action: 'error', message: expect.stringMatching(message) });
  });

  it('linha repetida diz qual é a primeira, para dar para juntar', () => {
    expect(plan([{ name: 'Roda' }, { name: 'RODA' }]).rows[1]).toMatchObject({ duplicateOf: 'Linha 2' });
  });

  it('sem categoria na planilha, a peça nova ganha a que o nome sugere; a que existe não muda', () => {
    const { changes } = plan([{ name: 'Servo MG90S' }, { quantity: 11 }], { components: [part({ category: 'mecanica' })] });
    expect(changes.map((c) => c.category)).toEqual(['motor', 'mecanica']);
  });

  it.each([
    ['Sensor ultrassônico HC-SR04', 'sensor'],
    ['ESP32 DevKit V1', 'controlador'],
    ['Baterias LiPo 3S', 'bateria'],
    ['Driver de motor TB6612FNG', 'eletronica'],
    ['ESC 60A', 'eletronica'],
    ['LED vermelho 5mm', 'eletronica'],
    ['Motores N20', 'motor'],
    ['Parafuso M3x10', 'mecanica'],
    ['Ferro de solda 60 W', 'ferramenta'],
    ['Escova', undefined],
    ['Item sem pista', undefined],
  ])('categoria sugerida para "%s": %s', (name, expected) => {
    expect(guessCategory(name)).toBe(expected);
  });

  it('o código gerado respeita o formato do cadastro', () => {
    const free = () => false;
    expect(skuFromName('Sensor de refletância QTR-8A', free)).toMatch(/^[A-Z0-9-]{3,20}$/);
    expect(skuFromName('Ø', free)).toMatch(/^[A-Z0-9-]{3,20}$/);
    expect(skuFromName('Bateria LiPo 2S 850 mAh nova', (s) => !s.endsWith('-12'))).toMatch(/^.{17}-12$/);
  });

  it('peso, preço e medidas: o que falta na planilha fica como está na peça', () => {
    const { changes } = plan([{ price: 39.9, quantity: 10 }, { name: 'Roda', weightG: 5 }]);
    expect(changes[0]).toMatchObject({ weightG: 10, price: 39.9, dimensions: null });
    expect(changes[1]).toMatchObject({ weightG: 5, price: null });
  });
});
