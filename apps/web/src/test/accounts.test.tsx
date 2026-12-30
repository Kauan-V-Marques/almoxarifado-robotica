import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { server } from '../mocks/server';
import { renderApp } from './render';

const session = { accessToken: 'demo.2.member', user: { id: 2, name: 'Ana Souza', email: 'ana@almox.dev', role: 'member', permissions: [] } };
let requests: Record<string, unknown> = {};

const accept = (path: string, respond: () => Response) =>
  http.post(`*/api/auth/${path}`, async ({ request }) => {
    requests[path] = await request.json();
    return respond();
  });

beforeEach(() => {
  requests = {};
  server.use(http.get('*/api/auth/config', () => HttpResponse.json({ google: true, email: true })));
});

describe('tela de login', () => {
  it('mostra Google, criar conta e recuperar senha quando o servidor tem os dois ligados', async () => {
    renderApp('/login');

    expect(await screen.findByRole('link', { name: 'Entrar com o Google' })).toHaveAttribute(
      'href',
      expect.stringContaining('/api/auth/google?next=%2F'),
    );
    expect(screen.getByRole('link', { name: 'Criar conta' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Esqueci a senha' })).toBeInTheDocument();
  });

  it('esconde o que o servidor não tem', async () => {
    let asked = false;
    server.use(
      http.get('*/api/auth/config', () => {
        asked = true;
        return HttpResponse.json({ google: false, email: false });
      }),
    );
    renderApp('/login');

    await waitFor(() => expect(asked).toBe(true));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('explica por que o login com o Google não terminou', async () => {
    renderApp('/login?erro=google-use-senha');
    expect(await screen.findByRole('alert')).toHaveTextContent('Entre com a sua senha');
  });
});

describe('criar conta', () => {
  it('valida, envia e pede para abrir o e-mail', async () => {
    server.use(accept('register', () => HttpResponse.json({}, { status: 202 })));
    const { user } = renderApp('/criar-conta');

    await user.type(await screen.findByLabelText('Nome'), 'Carla Dias');
    await user.type(screen.getByLabelText('E-mail'), 'carla@equipe.com');
    await user.type(screen.getByLabelText('Senha'), 'curta1');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('Mínimo de 8 caracteres')).toBeInTheDocument();
    expect(requests.register).toBeUndefined();

    await user.type(screen.getByLabelText('Senha'), '2345');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByRole('status')).toHaveTextContent('carla@equipe.com');
    expect(requests.register).toEqual({ name: 'Carla Dias', email: 'carla@equipe.com', password: 'curta12345' });
  });

  it('o link do e-mail só é usado no clique, e então entra', async () => {
    server.use(accept('confirm-email', () => HttpResponse.json(session)));
    const { user, router } = renderApp('/confirmar-email#token=abc');

    const button = await screen.findByRole('button', { name: 'Confirmar e entrar' });
    expect(requests['confirm-email']).toBeUndefined();
    await user.click(button);

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(requests['confirm-email']).toEqual({ token: 'abc' });
  });
});

describe('recuperar senha', () => {
  it('a resposta não diz se a conta existe', async () => {
    server.use(accept('forgot-password', () => HttpResponse.json({}, { status: 202 })));
    const { user } = renderApp('/esqueci-senha');

    await user.type(await screen.findByLabelText('E-mail'), 'ana@almox.dev');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Se houver uma conta');
  });

  it('confere a repetição, salva e entra', async () => {
    server.use(accept('reset-password', () => HttpResponse.json(session)));
    const { user, router } = renderApp('/redefinir-senha#token=abc');

    await user.type(await screen.findByLabelText('Senha nova'), 'senhaNova1');
    await user.type(screen.getByLabelText('Repita a senha'), 'senhaNova');
    await user.click(screen.getByRole('button', { name: 'Salvar e entrar' }));
    expect(await screen.findByText('As senhas não são iguais')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Repita a senha'), '1');
    await user.click(screen.getByRole('button', { name: 'Salvar e entrar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(requests['reset-password']).toEqual({ token: 'abc', password: 'senhaNova1' });
  });

  it('link vencido: mostra o motivo e oferece outro', async () => {
    server.use(accept('reset-password', () => HttpResponse.json({ error: 'Este link venceu.' }, { status: 400 })));
    const { user } = renderApp('/redefinir-senha#token=velho');

    await user.type(await screen.findByLabelText('Senha nova'), 'senhaNova1');
    await user.type(screen.getByLabelText('Repita a senha'), 'senhaNova1');
    await user.click(screen.getByRole('button', { name: 'Salvar e entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Este link venceu.');
    expect(screen.getByRole('link', { name: 'Pedir outro link' })).toBeInTheDocument();
  });
});
