import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server } from '../mocks/server';
import * as photo from '../projects/photo';
import { renderApp } from './render';

const row = (name: string) => screen.getByText(name).closest('tr')!;

describe('componentes', () => {
  it('membro não vê o botão de cadastrar; capitão vê', async () => {
    renderApp('/componentes', { as: 'ana' });
    await screen.findByText('ESP32 DevKit V1');
    expect(screen.queryByRole('button', { name: /Novo componente/ })).not.toBeInTheDocument();
  });

  it('capitão cadastra um componente novo', async () => {
    const { user } = renderApp('/componentes', { as: 'captain' });

    await user.click(await screen.findByRole('button', { name: /Novo componente/ }));
    const dialog = screen.getByRole('dialog', { name: 'Novo componente' });
    await user.selectOptions(within(dialog).getByLabelText('Estoque'), 'Combate');
    await user.type(within(dialog).getByLabelText('Nome'), 'Servo MG90S');
    await user.type(within(dialog).getByLabelText('Código (SKU)'), 'mot-mg90s');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'motor');
    await user.clear(within(dialog).getByLabelText('Quantidade'));
    await user.type(within(dialog).getByLabelText('Quantidade'), '8');
    await user.type(within(dialog).getByLabelText('Onde fica guardado'), 'Gaveta B3');
    await user.type(within(dialog).getByLabelText('Peso (g)'), '13,4');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('13,4 g')).toBeInTheDocument();
    expect(await screen.findByText('MOT-MG90S')).toBeInTheDocument();
    expect(within(row('Servo MG90S')).getByText('Combate')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('capitão põe a foto da peça, qualquer um vê ampliada, e dá para tirar', async () => {
    vi.spyOn(photo, 'shrinkPhoto').mockResolvedValue(new Blob(['foto'], { type: 'image/jpeg' }));
    const { user } = renderApp('/componentes', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: 'Editar Arduino Nano' }));
    await user.upload(screen.getByLabelText('Foto da peça (opcional)'), new File(['x'], 'nano.png', { type: 'image/png' }));
    expect(await screen.findByAltText('Foto escolhida')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await user.click(await screen.findByRole('button', { name: 'Ver a foto de Arduino Nano' }));
    const dialog = screen.getByRole('dialog', { name: 'Arduino Nano' });
    expect(await within(dialog).findByAltText('Foto de Arduino Nano')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));

    await user.click(screen.getByRole('button', { name: 'Editar Arduino Nano' }));
    await user.click(await screen.findByRole('button', { name: 'Tirar a foto' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Ver a foto de Arduino Nano' })).not.toBeInTheDocument());
  });

  it('se só a foto falhar, salvar de novo não cadastra a peça duas vezes', async () => {
    vi.spyOn(photo, 'shrinkPhoto').mockResolvedValue(new Blob(['foto'], { type: 'image/jpeg' }));
    server.use(http.put('*/api/components/:id/photo', () => HttpResponse.json({ error: 'Acabou o espaço' }, { status: 413 }), { once: true }));
    const { user } = renderApp('/componentes', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: /Novo componente/ }));
    const dialog = within(screen.getByRole('dialog'));
    await user.upload(dialog.getByLabelText('Foto da peça (opcional)'), new File(['x'], 'servo.jpg', { type: 'image/jpeg' }));
    await user.type(dialog.getByLabelText('Nome'), 'Servo');
    await user.type(dialog.getByLabelText('Código (SKU)'), 'SERVO');
    await user.type(dialog.getByLabelText('Onde fica guardado'), 'B3');
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('A peça foi salva, mas a foto não. Acabou o espaço');

    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('button', { name: 'Ver a foto de Servo' })).toBeInTheDocument();
    expect(screen.getAllByText('SERVO')).toHaveLength(1);
  });

  it('os botões de estoque filtram a lista', async () => {
    const { user } = renderApp('/componentes', { as: 'ana' });
    await screen.findByText('ESP32 DevKit V1');

    await user.click(screen.getByRole('button', { name: 'Sumô' }));

    expect(await screen.findByText('Roda de silicone 34 mm')).toBeInTheDocument();
    expect(screen.queryByText('ESP32 DevKit V1')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Estoques' })).not.toBeInTheDocument();
  });

  it('a gaveta do painel abre os componentes daquele estoque', async () => {
    const { user } = renderApp('/', { as: 'ana' });
    await user.click(await screen.findByRole('link', { name: /^Sumô ?2 ?tipos/ }));

    expect(await screen.findByText('Roda de silicone 34 mm')).toBeInTheDocument();
    expect(screen.queryByText('ESP32 DevKit V1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sumô' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('capitão cria, renomeia e exclui um estoque; com peças não dá para excluir', async () => {
    const { user } = renderApp('/componentes', { as: 'captain' });
    await screen.findByText('ESP32 DevKit V1');
    await user.click(screen.getByRole('button', { name: 'Estoques' }));
    const dialog = screen.getByRole('dialog', { name: 'Estoques' });
    expect(within(dialog).getByRole('button', { name: 'Excluir Eletrônica' })).toBeDisabled();

    await user.type(within(dialog).getByLabelText('Novo estoque'), 'Drone');
    await user.click(within(dialog).getByRole('button', { name: 'Criar estoque' }));
    await user.click(await within(dialog).findByRole('button', { name: 'Renomear Drone' }));
    const field = within(dialog).getByLabelText('Novo nome de Drone');
    await user.clear(field);
    await user.type(field, 'Sumô');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar nome' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Já existe');

    await user.click(within(dialog).getByRole('button', { name: 'Excluir Drone' }));
    await waitFor(() => expect(within(dialog).queryByText(/Drone/)).not.toBeInTheDocument());
  });

  it('clicar fora da janela não fecha nem apaga o que foi digitado; o X fecha', async () => {
    const { user } = renderApp('/componentes', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: /Novo componente/ }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nome'), 'Bateria');

    await user.click(dialog.parentElement!);
    expect(within(screen.getByRole('dialog')).getByLabelText('Nome')).toHaveValue('Bateria');

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('mostra qual campo a API recusou, e não só "Dados inválidos"', async () => {
    server.use(
      http.post('*/api/components', () =>
        HttpResponse.json({ error: 'Dados inválidos.', details: { stockId: ['Escolha um estoque'] } }, { status: 400 }),
      ),
    );
    const { user } = renderApp('/componentes', { as: 'captain' });
    await user.click(await screen.findByRole('button', { name: /Novo componente/ }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText('Nome'), 'Bateria');
    await user.type(dialog.getByLabelText('Código (SKU)'), '1000');
    await user.type(dialog.getByLabelText('Onde fica guardado'), 'B3');
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent('Dados inválidos. Estoque: Escolha um estoque');
  });

  it('busca por nome ou código', async () => {
    const { user } = renderApp('/componentes', { as: 'ana' });
    await screen.findByText('ESP32 DevKit V1');

    await user.type(screen.getByLabelText('Buscar por nome, código ou local'), 'sen-');

    expect(await screen.findByText('Sensor ultrassônico HC-SR04')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('ESP32 DevKit V1')).not.toBeInTheDocument());
  });

  it('enquanto busca, a lista anterior continua na tela, e digitar não faz um pedido por letra', async () => {
    const { user } = renderApp('/componentes', { as: 'ana' });
    await screen.findByText('ESP32 DevKit V1');
    const searches: string[] = [];
    server.events.on('request:start', ({ request }) => {
      const search = new URL(request.url).searchParams.get('search');
      if (search) searches.push(search);
    });

    await user.type(screen.getByLabelText('Buscar por nome, código ou local'), 'ultrassonico');
    expect(screen.queryByText('Carregando...')).not.toBeInTheDocument();
    expect(screen.getByText('ESP32 DevKit V1')).toBeInTheDocument();

    await waitFor(() => expect(screen.queryByText('ESP32 DevKit V1')).not.toBeInTheDocument());
    expect(screen.getByText('Sensor ultrassônico HC-SR04')).toBeInTheDocument();
    expect(searches).toEqual(['ultrassonico']);
    server.events.removeAllListeners();
  });

  it('pegar emprestado atualiza o disponível', async () => {
    const { user } = renderApp('/componentes', { as: 'ana' });
    await screen.findByText('Motor N20 1000 rpm');
    expect(within(row('Motor N20 1000 rpm')).getByText('12/12')).toBeInTheDocument();

    await user.click(within(row('Motor N20 1000 rpm')).getByRole('button', { name: 'Pegar emprestado' }));
    const dialog = screen.getByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Quantidade'));
    await user.type(within(dialog).getByLabelText('Quantidade'), '4');
    await user.type(within(dialog).getByLabelText('Para que vai usar?'), 'Robô de sumô novo');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar empréstimo' }));

    expect(await within(row('Motor N20 1000 rpm')).findByText('8/12')).toBeInTheDocument();
  });

  it('mostra o erro da API ao pedir mais do que há disponível', async () => {
    const { user } = renderApp('/componentes', { as: 'ana' });
    await screen.findByText('ESP32 DevKit V1');

    await user.click(within(row('ESP32 DevKit V1')).getByRole('button', { name: 'Pegar emprestado' }));
    const dialog = screen.getByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Quantidade'));
    await user.type(within(dialog).getByLabelText('Quantidade'), '3');
    await user.type(within(dialog).getByLabelText('Para que vai usar?'), 'Teste');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar empréstimo' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Só há 2 unidade(s)');
  });
});
