import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { daysUntil, deadlineText } from '../components/deadline';
import { server } from '../mocks/server';
import { renderApp } from './render';

const row = (name: RegExp) => screen.getByText(name).closest('tr')!;
const notice = () => screen.getByRole('status', { name: 'Avisos' });

describe('mais prazo', () => {
  it('mostra quanto falta, estende o prazo e conta quantas vezes', async () => {
    const { user } = renderApp('/emprestimos', { as: 'ana', toaster: true });
    await screen.findByText('2× ESP32 DevKit V1');
    expect(screen.getByText('Faltam 4 dias')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mais prazo' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Mais prazo para ESP32 DevKit V1' }));
    const field = dialog.getByLabelText('Devolver daqui a quantos dias?');
    expect(field).toHaveValue(11);

    const submit = async (days: string) => {
      await user.clear(field);
      await user.type(field, days);
      await user.click(dialog.getByRole('button', { name: 'Confirmar novo prazo' }));
    };
    await submit('90');
    expect(dialog.getByText('Máximo de 60 dias')).toBeInTheDocument();
    await submit('2');
    expect(await dialog.findByRole('alert')).toHaveTextContent('Escolha mais dias');

    await submit('10');
    expect(await screen.findByText('Faltam 10 dias')).toBeInTheDocument();
    expect(screen.getByText('Prazo estendido 1×')).toBeInTheDocument();
    expect(notice()).toHaveTextContent(/Novo prazo: \d{2}\/\d{2}\/\d{4}/);
  });

  it('o capitão vê o botão em todos; quem não pode pegar peças não vê', async () => {
    renderApp('/emprestimos', { as: 'captain' });
    expect(await screen.findAllByRole('button', { name: 'Mais prazo' })).toHaveLength(3);
    cleanup();

    server.use(http.post('*/api/auth/refresh', () =>
      HttpResponse.json({ accessToken: 'demo.2.member', user: { id: 2, name: 'Ana Souza', email: 'ana@almox.dev', role: 'member', permissions: [] } }),
    ));
    renderApp('/emprestimos', { as: 'ana' });
    await screen.findByText('2× ESP32 DevKit V1');
    expect(screen.queryByRole('button', { name: 'Mais prazo' })).not.toBeInTheDocument();
  });

  it.each([
    ['2026-03-10T23:50:00', 'Vence hoje'],
    ['2026-03-11T00:10:00', 'Vence amanhã'],
    ['2026-03-17T08:00:00', 'Faltam 7 dias'],
    ['2026-03-09T23:59:00', 'Venceu ontem'],
    ['2026-03-05T12:00:00', 'Venceu há 5 dias'],
  ])('prazo %s: %s', (due, text) => {
    expect(deadlineText(daysUntil(due, new Date('2026-03-10T12:00:00')))).toBe(text);
  });
});

describe('devolução', () => {
  it('registra e tira o empréstimo da lista', async () => {
    const { user } = renderApp('/emprestimos', { as: 'captain' });
    await screen.findByText(/Sensor de refletância/);
    await user.click(within(row(/Sensor de refletância/)).getByRole('button', { name: 'Registrar devolução' }));
    await waitFor(() => expect(screen.queryByText(/Sensor de refletância/)).not.toBeInTheDocument());
  });

  it('com mais de uma unidade, pergunta quantas voltaram', async () => {
    const { user } = renderApp('/emprestimos', { as: 'ana', toaster: true });
    await screen.findByText('2× ESP32 DevKit V1');
    await user.click(screen.getByRole('button', { name: 'Registrar devolução' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Devolver ESP32 DevKit V1' }));
    const field = dialog.getByLabelText('Quantas estão voltando? (de 2)');
    expect(field).toHaveValue(2);

    await user.clear(field);
    await user.type(field, '3');
    await user.click(dialog.getByRole('button', { name: 'Confirmar devolução' }));
    expect(dialog.getByText('Use um número de 1 a 2')).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, '1');
    await user.click(dialog.getByRole('button', { name: 'Confirmar devolução' }));
    expect(await screen.findByText('1× ESP32 DevKit V1')).toBeInTheDocument();
    expect(notice()).toHaveTextContent('Devolução registrada. Falta devolver 1.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['/emprestimos', 'Registrar devolução'],
    ['/', 'Devolver'],
  ])('em %s, se falhar, diz que não foi registrada e por quê', async (path, button) => {
    server.use(http.post('*/api/loans/:id/return', () => HttpResponse.error()));
    const { user } = renderApp(path, { as: 'captain', toaster: true });
    await user.click((await screen.findAllByRole('button', { name: button }))[0]!);
    await waitFor(() =>
      expect(notice()).toHaveTextContent('A devolução não foi registrada. Não foi possível conectar ao servidor.'),
    );
  });
});
