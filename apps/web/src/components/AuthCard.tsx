import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { RaceTrack } from './RaceTrack';
import { Robot } from './Robot';

/** Moldura das telas de quem ainda não entrou: a pista de um lado, o formulário do outro. */
export function AuthCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] lg:grid-cols-[1.1fr_1fr] lg:grid-rows-1">
      <div className="relative flex items-center overflow-hidden bg-mat text-white lg:flex-col lg:items-stretch lg:justify-between">
        <h1 className="flex items-center gap-3 p-5 text-xl font-bold lg:p-10 lg:text-4xl">
          <Robot size={34} /> Almoxarifado da Equipe
        </h1>
        <RaceTrack className="mx-auto hidden max-h-[72vh] w-full max-w-xl px-10 lg:block" />
        <p className="hidden max-w-md p-10 text-white/80 lg:block">As peças, os empréstimos e os robôs da equipe num lugar só.</p>
      </div>
      <main className="flex items-start justify-center bg-white p-6 pt-10 lg:items-center lg:pt-6 dark:bg-zinc-900">
        <div className="w-full max-w-sm">
          <h2 className="mb-6 text-2xl font-bold">{title ?? 'Entrar'}</h2>
          {children}
        </div>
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
