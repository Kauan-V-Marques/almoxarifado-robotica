import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type CellValue, classifyTitle, detectLayout, type Sheet, toNumber } from '../spreadsheet/columns';
import * as files from '../spreadsheet/files';
import { mergeDuplicates, readDrafts, toImportRow } from '../spreadsheet/parse';
import { renderApp } from './render';

const STOCKS = ['Combate', 'Eletrônica', 'Sumô'];

function read(data: CellValue[][]) {
  const layout = detectLayout(data, STOCKS)!;
  const sheets = [{ sheet: 'Plan1', data }];
  return readDrafts(sheets, { layouts: { Plan1: layout }, defaultStock: 'Eletrônica', stockFromSheetName: false, stockNames: STOCKS });
}

describe('títulos das colunas', () => {
  it.each([
    ['Componhente', 'name'],
    ['Nome do componente', 'name'],
    ['Descrição', 'name'],
    ['QTD.', 'quantity'],
    ['Quantidade em estoque', 'quantity'],
    ['Quantidae atual', 'quantity'],
    ['Quantidade mínima', 'minQuantity'],
    ['Estoque mínimo', 'minQuantity'],
    ['Estoque', 'stock'],
    ['Código do componente', 'sku'],
    ['Tipo de peça', 'category'],
    ['Onde está guardado', 'location'],
    ['Preço unitário', 'price'],
    ['Peso (kg)', 'weight'],
    ['Dimensões', 'dimensions'],
    ['Valor total', 'ignore'],
    ['Data da compra', 'ignore'],
    ['Motor N20', null],
    ['Lista de todos os itens que a equipe comprou', null],
  ])('%s: %s', (title, expected) => {
    expect(classifyTitle(title)).toBe(expected);
  });
});

describe('leitura da planilha', () => {
  it('entende colunas fora de ordem, com título antes, erros de digitação e colunas que não interessam', () => {
    const drafts = read([
      ['Controle de peças 2026'],
      [],
      ['Item', 'Preço', 'Qtde', 'Gaveta', 'Componhente', 'Cód.'],
      [1, 25.9, '12 un', 'B2', 'Motor  N20', 'mot n20'],
      [2, 3, 1200, null, 'Parafuso M3', 7],
      [null, null, null, null, null, null],
      [null, null, 1212, null, 'TOTAL', null],
    ]);
    expect(drafts).toEqual([
      { ref: 'Linha 4', name: 'Motor N20', stock: 'Eletrônica', quantity: '12', sku: 'MOT-N20', category: '', minQuantity: '', location: 'B2', weight: '', price: '25,9', dimensions: '' },
      { ref: 'Linha 5', name: 'Parafuso M3', stock: 'Eletrônica', quantity: '1200', sku: '007', category: '', minQuantity: '', location: '', weight: '', price: '3', dimensions: '' },
    ]);
  });

  it('lê peso, preço e medidas; "Valor" que não é dinheiro fica de fora', () => {
    const drafts = read([['Peça', 'Qtd', 'Peso (kg)', 'Valor', 'Medidas'], ['Motor', 1, 0.0125, 'R$ 39,90', '26x12 mm'], ['Placa', 2, '30 g', 12.5, null]]);
    expect(drafts[0]).toMatchObject({ name: 'Motor', weight: '12,5', price: '39,9', dimensions: '26x12 mm' });
    expect(drafts[1]).toMatchObject({ weight: '30', price: '12,5' });
    expect(toImportRow(drafts[0]!).row).toMatchObject({ weightG: 12.5, price: 39.9 });

    const resistors = read([['Item', 'Valor', 'Qtd'], ['Resistor', '10k', 5], ['Resistor SMD', '4k7', 5]]);
    expect(resistors[0]).toMatchObject({ name: 'Resistor', price: '', quantity: '5' });
  });

  it('sem cabeçalho nenhum, descobre pelo conteúdo', () => {
    const data = [
      [1, 'sumo', 'Roda de silicone', 'Gaveta 3', 4, 'Mecânica'],
      [2, 'Combate', 'Bateria 4S', 'Armário 1', 6, 'Baterias'],
      [3, 'Sumô', 'Motor N20', 'Caixa 2', 4, 'Motor'],
    ];
    expect(detectLayout(data, STOCKS)).toEqual({ headerIndex: -1, columns: { stock: 1, name: 2, location: 3, quantity: 4, category: 5 } });
    expect(read(data)[1]).toMatchObject({ stock: 'Combate', name: 'Bateria 4S', quantity: '6', category: 'bateria', location: 'Armário 1' });
  });

  it('"Estoque" com números é a quantidade; com nomes, é o estoque', () => {
    expect(read([['Item', 'Estoque'], ['Roda', 4], ['Pneu', 2]])[0]).toMatchObject({ stock: 'Eletrônica', quantity: '4' });
    expect(read([['Item', 'Estoque', 'Qtd'], ['Roda', 'sumo', 4]])[0]).toMatchObject({ stock: 'Sumô', quantity: '4' });
  });

  it('uma linha só com o nome do estoque separa as peças de baixo', () => {
    const drafts = read([['Nome', 'Qtd'], ['SUMÔ', null], ['Roda', 4], ['Combate', null], ['Arma', 1]]);
    expect(drafts.map((d) => [d.name, d.stock])).toEqual([['Roda', 'Sumô'], ['Arma', 'Combate']]);
  });

  it('sem coluna de quantidade, ainda lê as peças e diz o que falta', () => {
    const [draft] = read([['Peça', 'Local'], ['Roda', 'B1']]);
    expect(draft).toMatchObject({ name: 'Roda', quantity: '' });
    expect(toImportRow(draft!)).toEqual({ error: 'Falta a quantidade' });
    expect(toImportRow({ ...draft!, quantity: '1,5' })).toEqual({ error: 'Use um número inteiro' });
    expect(toImportRow({ ...draft!, quantity: '3' }).row).toEqual({ ref: 'Linha 2', stock: 'Eletrônica', name: 'Roda', quantity: 3, location: 'B1' });
  });

  it('planilha sem nada parecido com peça não é entendida', () => {
    expect(detectLayout([[1, 2], [3, 5]], STOCKS)).toBeNull();
  });

  it('números escritos de vários jeitos', () => {
    expect(['12', '12 un', '1.200', 'x3', '4 peças', '2,5', 'muitos', '', null].map(toNumber)).toEqual([12, 12, 1200, 3, 4, 2.5, null, null, null]);
  });

  it('juntar repetidas soma tudo na primeira', () => {
    const drafts = read([['Nome', 'Qtd'], ['Roda', 4], ['Fio', 1], ['roda', 2], ['RODA', 3]]);
    const merged = mergeDuplicates(drafts, new Map([['Linha 4', 'Linha 2'], ['Linha 5', 'Linha 2']]));
    expect(merged.map((d) => [d.name, d.quantity])).toEqual([['Roda', '9'], ['Fio', '1']]);
  });
});

describe('tela de importação', () => {
  beforeEach(() => vi.restoreAllMocks());

  async function choose(sheets: Sheet[] | Error) {
    vi.spyOn(files, 'readWorkbook').mockImplementation(async () => {
      if (sheets instanceof Error) throw sheets;
      return sheets;
    });
    const view = renderApp('/componentes', { as: 'captain' });
    await screen.findByText('ESP32 DevKit V1');
    await view.user.click(screen.getByRole('button', { name: 'Importar Excel' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Importar do Excel' }));
    await view.user.upload(dialog.getByLabelText(/Escolher planilha/), new File(['x'], 'pecas.xlsx'));
    return { ...view, dialog };
  }
  const sheet = (...data: CellValue[][]): Sheet[] => [{ sheet: 'Plan1', data }];

  it('diz o que falta, completa uma peça na mão e o resto de uma vez, e importa', async () => {
    const { user, dialog } = await choose(
      sheet(['Qtd', 'Componhente', 'Estoque'], [9, 'ESP32 DevKit V1', 'Eletrônica'], [null, 'Hélice', 'Drone'], [null, 'Escova', 'Drone'], [null, 'Trava', 'Drone']),
    );
    expect(await dialog.findByText('0 nova(s) · 1 para atualizar · 0 sem mudança · 3 para corrigir')).toBeInTheDocument();
    const missing = within(dialog.getByRole('region', { name: 'Informações que faltam' }));
    expect(missing.getAllByText(/falta em 3 peça/)[0]).toHaveTextContent('Quantidade falta em 3 peça(s)');

    await user.type(dialog.getByLabelText('Quantidade: Linha 3'), '8');
    await waitFor(() => expect(missing.getAllByText(/falta em 2 peça/)[0]).toHaveTextContent('Quantidade'));
    await user.type(missing.getByLabelText('Quantidade para todas'), '1');
    await user.click(missing.getAllByRole('button', { name: 'Preencher todas' })[0]!);

    expect(await dialog.findByText('3 nova(s) · 1 para atualizar · 0 sem mudança · 0 para corrigir')).toBeInTheDocument();
    expect(dialog.getByText('Estoques que serão criados: Drone')).toBeInTheDocument();
    // Hélice: categoria sugerida pelo nome. Escova e Trava: não dá para saber
    expect(within(dialog.getByLabelText('Categoria: Linha 3')).getByText('Mecânica (sugerida)')).toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText('Categoria para todas'), 'ferramenta');
    await user.click(dialog.getAllByRole('button', { name: 'Preencher todas' })[0]!);
    expect(await dialog.findByRole('button', { name: 'Para completar (0)' })).toBeInTheDocument();

    await waitFor(() => expect(dialog.getByRole('button', { name: 'Importar 4 peça(s)' })).toBeEnabled());
    await user.click(dialog.getByRole('button', { name: 'Importar 4 peça(s)' }));
    expect(await dialog.findByText('Pronto: 3 peça(s) cadastrada(s) e 1 atualizada(s).')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.getByText('Hélice').closest('tr')).toHaveTextContent('Mecânica'));
    expect(screen.getByText('Hélice').closest('tr')).toHaveTextContent('8/8');
    expect(screen.getByText('Escova').closest('tr')).toHaveTextContent('Ferramenta');
  });

  it('a linha que está sendo completada não some da vista "Para completar"; dá para tirar uma linha', async () => {
    const { user, dialog } = await choose(sheet(['Nome', 'Qtd'], ['Roda nova', 4], ['Pneu', null], ['Anotação', null]));
    await user.click(await dialog.findByRole('button', { name: 'Para completar (2)' }));
    expect(dialog.queryByLabelText('Nome: Linha 2')).not.toBeInTheDocument();

    await user.type(dialog.getByLabelText('Quantidade: Linha 3'), '12');
    await user.click(dialog.getByRole('button', { name: 'Tirar da importação: Linha 4' }));
    expect(dialog.getByLabelText('Quantidade: Linha 3')).toHaveValue('12');
    expect(await dialog.findByText('2 nova(s) · 0 para atualizar · 0 sem mudança · 0 para corrigir')).toBeInTheDocument();
  });

  it('junta linhas repetidas', async () => {
    const { user, dialog } = await choose(sheet(['Nome', 'Qtd'], ['Pneu', 4], ['pneu', 3]));
    await user.click(await dialog.findByRole('button', { name: 'Juntar e somar as quantidades' }));
    expect(await dialog.findByText(/^1 nova\(s\)/)).toBeInTheDocument();
    expect(dialog.getByLabelText('Quantidade: Linha 2')).toHaveValue('7');
  });

  it('dá para corrigir uma coluna que foi entendida errado', async () => {
    const { user, dialog } = await choose(sheet(['Nome', 'Apelido', 'Qtd'], ['A1', 'Motor grande', 4]));
    await dialog.findByLabelText('Nome: Linha 2');
    await user.selectOptions(dialog.getByLabelText('Nome da peça'), 'B: Apelido (ex.: Motor grande)');
    expect(dialog.getByLabelText('Nome: Linha 2')).toHaveValue('Motor grande');
  });

  it('cada aba vira um estoque, e avisa das abas sem peças', async () => {
    const { dialog } = await choose([
      { sheet: 'Sumô', data: [['Nome', 'Qtd'], ['Pneu', 4]] },
      { sheet: 'Combate', data: [['Qtd', 'Peça'], [1, 'Arma']] },
      { sheet: 'Notas', data: [[1, 2]] },
    ]);
    expect(await dialog.findByLabelText('Estoque: Sumô, linha 2')).toHaveValue('Sumô');
    expect(dialog.getByLabelText('Estoque: Combate, linha 2')).toHaveValue('Combate');
    expect(dialog.getByText('Abas em que não achei peças: Notas')).toBeInTheDocument();
  });

  it('arquivo que não abre dá uma mensagem que ajuda; planilha sem peças deixa apontar a coluna', async () => {
    const { user, dialog } = await choose(new Error('zip'));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Use uma planilha .xlsx');

    vi.spyOn(files, 'readWorkbook').mockResolvedValue(sheet(['X1', 5], ['X2', 6]));
    await user.upload(dialog.getByLabelText(/Escolher planilha/), new File(['x'], 'b.xlsx'));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Não encontrei peças');
    await user.selectOptions(dialog.getByLabelText('Nome da peça'), 'A: sem título (ex.: X1)');
    expect(await dialog.findByLabelText('Nome: Linha 1')).toHaveValue('X1');
  });

  it('exporta a lista que está na tela; quem só pega emprestado não vê a importação', async () => {
    const download = vi.spyOn(files, 'downloadComponents').mockResolvedValue();
    const { user } = renderApp('/componentes', { as: 'ana' });
    await user.click(await screen.findByRole('button', { name: 'Sumô' }));
    await screen.findByText('Roda de silicone 34 mm');
    await waitFor(() => expect(screen.queryByText('ESP32 DevKit V1')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Exportar Excel' }));

    expect(download.mock.calls[0]![0].map((c) => c.stockName)).toEqual(['Sumô', 'Sumô']);
    expect(screen.queryByRole('button', { name: 'Importar Excel' })).not.toBeInTheDocument();
  });
});
