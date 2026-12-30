import { Robot } from '../components/Robot';
import { Button } from '../components/ui';

/** Endereço que não existe ou erro inesperado na tela. */
export function ErrorPage({ missing = false }: { missing?: boolean }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <Robot size={64} />
      <h1 className="text-2xl font-bold">{missing ? 'Esta página não existe' : 'Algo quebrou nesta tela'}</h1>
      <p className="max-w-sm text-zinc-600 dark:text-zinc-400">
        {missing ? 'O robô saiu da linha. Confira o endereço ou volte ao painel.' : 'Recarregue a página. O que já foi salvo não se perde.'}
      </p>
      <Button onClick={() => (missing ? window.location.assign(import.meta.env.BASE_URL) : window.location.reload())}>
        {missing ? 'Voltar ao painel' : 'Recarregar'}
      </Button>
    </main>
  );
}
