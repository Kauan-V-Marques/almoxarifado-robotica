import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as files from '../spreadsheet/files';
import { parseSheets, type Sheet } from '../spreadsheet/parse';
import { renderApp } from './render';

const options = { defaultStock: 'Eletrônica', stockFromSheetName: false };
const parse = (data: Sheet['data'], over = {}) => parseSheets([{ sheet: 'Plan1', data }], { ...options, ...over });

describe('leitura da planilha', () => {
  it('acha o cabeçalho depois do título, com outros nomes, e ignora linhas vazias e o total', () => {
    const { rows } = parse([
      ['Controle de peças 2026', null, null],
      [null, null, null],
      ['Cód.', 'PEÇA', 'Qtde', 'Tipo', 'Gaveta', 'Mínimo'],
      ['mot n20', 'Motor  N20', '12 un', 'Sensores', 'B2', 3],
      [7, 'Parafuso M3', 1200, 'parafusos', null, null],
      [null, null, null, null, null, null],
      [null, 'TOTAL', 1212, null, null, null],
    ]);
    expect(rows.map((r) => r.row)).toEqual([
      { ref: 'Linha 4', stock: 'Eletrônica', name: 'Motor N20', quantity: 12, sku: 'MOT-N20', category: 'sensor', minQuantity: 3, location: 'B2' },
      { ref: 'Linha 5', stock: 'Eletrônica', name: 'Parafuso M3', quantity: 1200, sku: '007' },
    ]);
  });

  it('"Estoque" com números é a quantidade; com nomes, é o estoque', () => {
    expect(parse([['Item', 'Estoque'], ['Roda', 4]]).rows[0]!.row).toMatchObject({ stock: 'Eletrônica', quantity: 4 });
    expect(parse([['Item', 'Estoque', 'Qtd'], ['Roda', 'Sumô', 4]]).rows[0]!.row).toMatchObject({ stock: 'Sumô', quantity: 4 });
  });

  it('explica a linha que não dá para usar', () => {
    const { rows } = parse([['Nome', 'Quantidade', 'Código'], ['Roda', null, null], ['Fio', 1.5, null], ['Led', 3, 'ação/código-muito-comprido-mesmo']]);
    expect(rows.map((r) => r.error)).toEqual([
      expect.stringContaining('Falta a quantidade'),
      'Use um número inteiro',
      expect.stringContaining('Use de 3 a 20'),
    ]);
  });

  it('cada aba pode ser um estoque; aba sem cabeçalho é avisada', () => {
    const sheets = [
      { sheet: 'Sumô', data: [['Nome', 'Qtd'], ['Roda', 4]] },
      { sheet: 'Combate', data: [['Nome', 'Qtd'], ['Arma', 1]] },
      { sheet: 'Notas', data: [['comprar mais']] },
      { sheet: 'Vazia', data: [] },
    ];
    const { rows, skippedSheets } = parseSheets(sheets, { ...options, stockFromSheetName: true });
    expect(rows.map((r) => [r.ref, r.stock])).toEqual([['Sumô, linha 2', 'Sumô'], ['Combate, linha 2', 'Combate']]);
    expect(skippedSheets).toEqual(['Notas']);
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

  it('mostra o que vai acontecer, importa só as linhas certas e atualiza a lista', async () => {
    const { user, dialog } = await choose([
      { sheet: 'Plan1', data: [['Nome', 'Qtd', 'Estoque'], ['ESP32 DevKit V1', 9, 'Eletrônica'], ['Hélice', 8, 'Drone'], ['Sem número', null, 'Drone']] },
    ]);

    expect(await dialog.findByText(/1 nova\(s\) · 1 para atualizar · 0 sem mudança · 1 com/)).toBeInTheDocument();
    expect(dialog.getByText('Estoques que serão criados: Drone')).toBeInTheDocument();
    expect(dialog.getByText(/Falta a quantidade/)).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Importar 2 peça(s)' }));
    expect(await dialog.findByText('Pronto: 1 peça(s) cadastrada(s) e 1 atualizada(s).')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.getByText('Hélice').closest('tr')).toHaveTextContent('Drone'));
    expect(screen.getByRole('button', { name: 'Drone' })).toBeInTheDocument();
  });

  it('arquivo que não abre e planilha sem cabeçalho dão mensagens que ajudam', async () => {
    const broken = await choose(new Error('zip'));
    expect(await broken.dialog.findByRole('alert')).toHaveTextContent('Use uma planilha .xlsx');

    vi.spyOn(files, 'readWorkbook').mockResolvedValue([{ sheet: 'A', data: [['oi']] }]);
    await broken.user.upload(broken.dialog.getByLabelText(/Escolher planilha/), new File(['x'], 'b.xlsx'));
    expect(await broken.dialog.findByText(/precisa de um cabeçalho/)).toBeInTheDocument();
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
