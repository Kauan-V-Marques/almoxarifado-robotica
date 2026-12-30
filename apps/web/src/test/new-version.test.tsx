import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { NewVersionNotice } from '../components/NewVersionNotice';

const page = (hash: string) => `<script type="module" src="/assets/index-${hash}.js"></script>`;
const script = document.createElement('script');

beforeEach(() => {
  script.type = 'module';
  script.setAttribute('src', '/assets/index-antigo.js');
  // Sem executar: o jsdom não carrega scripts externos
  document.head.append(script);
});
afterEach(() => {
  script.remove();
  vi.restoreAllMocks();
});

async function backToTab(published: string) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(page(published)));
  render(<NewVersionNotice />);
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60_000);
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
}

it('avisa quando o site publicado mudou', async () => {
  await backToTab('novo');
  expect(await screen.findByRole('status')).toHaveTextContent('O site foi atualizado.');
  expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
});

it('não incomoda quando a versão é a mesma', async () => {
  await backToTab('antigo');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
