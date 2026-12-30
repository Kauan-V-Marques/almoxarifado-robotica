import type { ProjectItem } from '@almox/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server } from '../mocks/server';
import * as photo from '../projects/photo';
import { barsOf } from '../projects/ProjectCharts';
import { renderApp } from './render';

// O jsdom não tem WebGL: aqui basta saber que o modelo certo foi para a tela
vi.mock('../projects/StlViewer', () => ({
  default: ({ name, file }: { name: string; file: Blob }) => <p>{`3D de ${name}, ${file.size} bytes`}</p>,
}));

vi.mock('../projects/stage', () => ({ photoOfStl: async () => new Blob(['foto']) }));

const row = (name: string) => screen.getByRole('cell', { name: new RegExp(name) }).closest('tr')!;

describe('projetos', () => {
  it('a lista avisa que peça falta e para qual projeto', async () => {
    renderApp('/projetos', { as: 'ana' });
    const notice = await screen.findByRole('region', { name: 'Peças que faltam para os projetos' });
    expect(notice).toHaveTextContent('Falta 1 Bateria LiPo 2S 850 mAh para Trovão 2');
    expect(screen.getByRole('link', { name: /Trovão 2.*Falta 1 peça/ })).toBeInTheDocument();
  });

  it('soma o peso, compara com o limite e mostra o 3D', async () => {
    renderApp('/projetos/1', { as: 'ana' });
    expect(await screen.findByText('377,8 g')).toBeInTheDocument();
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', '377,8 g de 500 g');
    expect(await screen.findByText(/3D de trovao-montagem.stl, \d+ bytes/)).toBeInTheDocument();
  });

  it('membro só vê: sem editar e sem baixar, até o capitão liberar', async () => {
    renderApp('/projetos/1', { as: 'ana' });
    await screen.findByText('Peças do projeto');
    for (const name of [/Adicionar peça/, /Editar projeto/, /Baixar/, /Apagar/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByText(/peça a permissão a um capitão/)).toBeInTheDocument();
  });

  it('adiciona peça do estoque e peso avulso, e avisa quando a quantidade passa do estoque', async () => {
    const { user } = renderApp('/projetos/2', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: /Adicionar peça/ }));
    await user.type(screen.getByLabelText('Buscar peça no estoque'), 'roda');
    await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(1));
    await user.click(screen.getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Adicionar ao projeto' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // 16 no estoque, e o Trovão já usa 4
    const quantity = await screen.findByLabelText('Quantidade de Roda de silicone 34 mm');
    await user.clear(quantity);
    await user.type(quantity, '14{Enter}');
    expect(await within(row('Roda de silicone')).findByText('Faltam 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Adicionar peça/ }));
    await user.click(screen.getByRole('button', { name: 'Peso avulso' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar ao projeto' }));
    expect(screen.getByText('Informe o peso estimado')).toBeInTheDocument();
    await user.type(screen.getByLabelText('O que é'), 'Peso plástico');
    await user.type(screen.getByLabelText('Peso estimado (g)'), '0,1 kg');
    await user.click(screen.getByRole('button', { name: 'Adicionar ao projeto' }));
    expect(await screen.findAllByText('100 g')).not.toHaveLength(0);
  });

  it('cria um projeto com foto e arquivos e abre a tela dele', async () => {
    vi.spyOn(photo, 'shrinkPhoto').mockResolvedValue(new Blob(['foto'], { type: 'image/jpeg' }));
    URL.createObjectURL = () => 'blob:teste';
    URL.revokeObjectURL = () => undefined;
    const { user, router } = renderApp('/projetos', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: /Novo projeto/ }));
    await user.type(screen.getByLabelText('Nome'), 'Faísca');
    await user.type(screen.getByLabelText(/Limite de peso/), '3 kg');
    await user.upload(screen.getByLabelText('Foto do projeto'), new File(['x'], 'robo.png', { type: 'image/png' }));
    await user.upload(screen.getByLabelText('Arquivos do projeto'), [new File(['solid'], 'faisca.stl'), new File(['f3d'], 'faisca.f3d')]);
    await user.click(screen.getByRole('button', { name: 'Criar projeto' }));

    expect(await screen.findByRole('heading', { name: 'Faísca', level: 1 }, { timeout: 4000 })).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/projetos\/\d+$/);
    expect(await screen.findByText('3D de faisca.stl, 5 bytes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Baixar faisca.f3d' })).toBeInTheDocument();
    expect(await screen.findByAltText('Foto de Faísca')).toBeInTheDocument();
    expect(screen.getByText(/limite de 3 kg/)).toBeInTheDocument();
  });

  it('sem projeto nenhum, dá para criar um de exemplo', async () => {
    server.use(http.get('*/api/projects', () => HttpResponse.json([]), { once: true }));
    const { user } = renderApp('/projetos', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: 'Criar projeto de exemplo' }));
    expect(await screen.findByRole('heading', { name: 'Robô de exemplo', level: 1 }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getAllByText('387 g')).not.toHaveLength(0);
    expect(await screen.findByText(/3D de robo-de-exemplo.stl/)).toBeInTheDocument();
  });

  it('nem envia um tipo de arquivo que o sistema não aceita', async () => {
    const { user } = renderApp('/projetos/1', { as: 'captain' });
    const input = await screen.findByLabelText('Enviar arquivos');
    input.removeAttribute('accept');
    await user.upload(input, new File(['x'], 'virus.exe'));
    expect(await screen.findByRole('alert')).toHaveTextContent('virus.exe: Tipo de arquivo não aceito');
  });

  it('apagar um arquivo pede confirmação', async () => {
    const { user } = renderApp('/projetos/1', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: 'Apagar trovao-montagem.stl' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Apagar arquivo' }));
    expect(await screen.findByText('Nenhum arquivo guardado.')).toBeInTheDocument();
    expect(screen.getByText(/Envie um arquivo STL/)).toBeInTheDocument();
  });
});

describe('barras do gráfico', () => {
  const item = (id: number, over: Partial<ProjectItem> = {}): ProjectItem => ({
    id, componentId: id, name: `Peça ${id}`, stockName: 'Sumô', category: 'motor', quantity: 2, weightG: id, price: null, missing: 0, ...over,
  });

  it('da maior para a menor, juntando as pequenas quando são muitas', () => {
    const bars = barsOf(Array.from({ length: 10 }, (_, i) => item(i + 1)), 'weightG', 'item');
    expect(bars).toHaveLength(8);
    expect(bars[0]).toMatchObject({ name: 'Peça 10', value: 20 });
    expect(bars[7]).toMatchObject({ name: 'Outros 3', value: 12 });
  });

  it('agrupa por categoria e ignora o que não tem valor', () => {
    const items = [item(1), item(2), item(3, { category: null, componentId: null }), item(4, { weightG: null })];
    expect(barsOf(items, 'weightG', 'category').map((bar) => [bar.name, bar.value])).toEqual([['Motor e redução', 6], ['Fora do estoque', 6]]);
    expect(barsOf(items, 'price', 'item')).toEqual([]);
  });
});
