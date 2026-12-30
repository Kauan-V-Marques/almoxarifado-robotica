import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderApp } from './render';

const member = async (name: string) => within((await screen.findByText(name)).closest('li')!);

describe('contas da equipe', () => {
  it('o capitão principal e a própria conta não têm ações', async () => {
    renderApp('/membros', { as: 'captain' });
    const owner = await member('Capitã Demo');
    expect(owner.getByText('Capitão principal')).toBeInTheDocument();
    expect(owner.queryByRole('button')).not.toBeInTheDocument();
  });

  it('torna capitão depois de confirmar', async () => {
    const { user } = renderApp('/membros', { as: 'captain' });
    await user.click((await member('Ana Souza')).getByRole('button', { name: 'Tornar capitão' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tornar capitão' }));

    expect(await (await member('Ana Souza')).findByRole('button', { name: 'Tirar de capitão' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('bloqueia e desbloqueia', async () => {
    const { user } = renderApp('/membros', { as: 'captain' });
    await user.click((await member('Ana Souza')).getByRole('button', { name: 'Bloquear' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bloquear' }));
    await user.click(await (await member('Ana Souza')).findByRole('button', { name: 'Desbloquear' }));
    expect(await (await member('Ana Souza')).findByRole('button', { name: 'Bloquear' })).toBeInTheDocument();
  });

  it('explica por que não dá para apagar quem está com peças; cancelar não muda nada', async () => {
    const { user } = renderApp('/membros', { as: 'captain' });
    await user.click((await member('Bruno Lima')).getByRole('button', { name: 'Apagar Bruno Lima' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Apagar conta' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('empréstimo(s) em aberto');

    await user.click(dialog.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
  });
});
