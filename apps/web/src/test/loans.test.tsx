import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '../mocks/server';
import { renderApp } from './render';

const row = (name: RegExp) => screen.getByText(name).closest('tr')!;
const notice = () => screen.getByRole('status', { name: 'Avisos' });

describe('devolução', () => {
  it('registra e tira o empréstimo da lista', async () => {
    const { user } = renderApp('/emprestimos', { as: 'captain' });
    await screen.findByText(/Sensor de refletância/);
    await user.click(within(row(/Sensor de refletância/)).getByRole('button', { name: 'Registrar devolução' }));
    await waitFor(() => expect(screen.queryByText(/Sensor de refletância/)).not.toBeInTheDocument());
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
