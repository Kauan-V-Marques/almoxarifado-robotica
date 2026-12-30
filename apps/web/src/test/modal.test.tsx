import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';

import { Button, Field, Modal } from '../components/ui';

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Abrir</Button>
      <Button>Atrás da janela</Button>
      {open && (
        <Modal title="Janela" onClose={() => setOpen(false)}>
          <Field label="Nome" />
          <Button>Salvar</Button>
          <Button disabled>Desligado</Button>
        </Modal>
      )}
    </>
  );
}

it('a janela recebe o foco, segura o Tab e devolve o foco ao fechar', async () => {
  const user = userEvent.setup();
  render(<Page />);
  await user.click(screen.getByRole('button', { name: 'Abrir' }));
  expect(screen.getByRole('dialog', { name: 'Janela' })).toHaveFocus();

  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
  await user.tab();
  expect(screen.getByLabelText('Nome')).toHaveFocus();

  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Abrir' })).toHaveFocus();
});
