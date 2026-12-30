import { useEffect, useState } from 'react';

import { Button } from './ui';

const CHECK_EVERY_MS = 5 * 60_000;

const entryScript = (page: Document) =>
  page.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') ?? null;

/**
 * Uma aba aberta continua com o site antigo depois de uma publicação, e o servidor novo pode recusar
 * o que ela envia. Ao voltar para a aba, compara o arquivo principal (com hash no nome) com o publicado.
 */
export function NewVersionNotice() {
  const [outdated, setOutdated] = useState(false);

  useEffect(() => {
    const current = entryScript(document);
    if (!current) return; // desenvolvimento e testes: sem hash
    let lastCheck = Date.now();

    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastCheck < CHECK_EVERY_MS) return;
      lastCheck = Date.now();
      try {
        const response = await fetch(import.meta.env.BASE_URL, { cache: 'no-store' });
        const published = entryScript(new DOMParser().parseFromString(await response.text(), 'text/html'));
        if (response.ok && published && published !== current) setOutdated(true);
      } catch {
        // sem rede: tenta de novo na próxima vez
      }
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);

  if (!outdated) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-zinc-900 px-4 py-3 text-sm text-white shadow-xl dark:bg-zinc-100 dark:text-zinc-900"
    >
      O site foi atualizado.
      <Button onClick={() => window.location.reload()}>Recarregar</Button>
    </div>
  );
}
