import type { Permission } from '@almox/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '../mocks/server';
import { renderApp } from './render';

const box = (label: string) => screen.findByRole('checkbox', { name: label });

/** Ana com estas permissões, como a sessão devolvida pela API */
function anaCan(...permissions: Permission[]) {
  const user = { id: 2, name: 'Ana Souza', email: 'ana@almox.dev', role: 'member', permissions };
  server.use(http.post('*/api/auth/refresh', () => HttpResponse.json({ accessToken: 'demo.2.member', user })));
}

describe('tela de permissões', () => {
  it('salva ao marcar e mantém ao voltar; capitães não aparecem', async () => {
    const { user, router } = renderApp('/permissoes', { as: 'captain' });
    const create = await box('Cadastrar componentes: Ana Souza');
    expect(create).not.toBeChecked();
    expect(within(screen.getByRole('main')).queryByText('Capitã Demo')).not.toBeInTheDocument();

    await user.click(create);
    await user.click(await box('Pegar peças emprestadas: Ana Souza'));
    await user.click(await box('Ver os estoques de todas as categorias: Contas novas'));
    await router.navigate('/');
    await router.navigate('/permissoes');

    expect(await box('Cadastrar componentes: Ana Souza')).toBeChecked();
    expect(await box('Pegar peças emprestadas: Ana Souza')).not.toBeChecked();
    expect(await box('Ver os estoques de todas as categorias: Contas novas')).not.toBeChecked();
    expect(await box('Pegar peças emprestadas: Bruno Lima')).toBeChecked();
  });

  it('se a API recusar, desmarca de novo e mostra o motivo', async () => {
    server.use(http.patch('*/api/members/:id', () => HttpResponse.json({ error: 'Sem conexão com o banco.' }, { status: 422 })));
    const { user } = renderApp('/permissoes', { as: 'captain' });
    await user.click(await box('Cadastrar componentes: Ana Souza'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o banco.');
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Cadastrar componentes: Ana Souza' })).not.toBeChecked());
  });

  it('membro não abre a tela', async () => {
    const { router } = renderApp('/permissoes', { as: 'ana' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});

describe('o que o membro vê', () => {
  it('só os botões do que ele pode fazer', async () => {
    anaCan('viewAllStocks', 'createComponents');
    renderApp('/componentes', { as: 'ana' });

    expect(await screen.findByRole('button', { name: /Novo componente/ })).toBeInTheDocument();
    await screen.findByText('ESP32 DevKit V1');
    expect(screen.queryByRole('button', { name: 'Pegar emprestado' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Editar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Estoques' })).not.toBeInTheDocument();
  });

  it('sem categoria e sem ver todos os estoques, explica o que fazer', async () => {
    anaCan('borrow');
    server.use(
      http.get('*/api/stocks', () => HttpResponse.json([])),
      http.get('*/api/components', () => HttpResponse.json([])),
    );
    renderApp('/componentes', { as: 'ana' });
    expect(await screen.findByText(/ainda não está em nenhuma categoria/)).toBeInTheDocument();
  });
});
