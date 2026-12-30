import { Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** Moldura das telas de quem ainda não entrou. */
export function AuthCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 p-4 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 flex items-center gap-2">
          <Wrench className="text-orange-600" />
          <h1 className="text-xl font-bold">Almoxarifado da Equipe</h1>
        </div>
        {title && <h2 className="mb-4 text-lg font-semibold">{title}</h2>}
        {children}
      </main>
    </div>
  );
}

export function AuthLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-sm font-medium text-orange-700 hover:underline dark:text-orange-400">
      {children}
    </Link>
  );
}

/** Resposta de um envio de e-mail: a mesma, exista a conta ou não. */
export function EmailSent({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-sm text-zinc-700 dark:text-zinc-300">
        {children} Se não chegar em alguns minutos, olhe também a caixa de spam.
      </p>
      <AuthLink to="/login">Voltar para o login</AuthLink>
    </div>
  );
}
