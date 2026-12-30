import { type LoginInput, loginSchema } from '@almox/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useSearchParams } from 'react-router';

import { API_URL } from '../api/client';
import { messageOf } from '../api/errors';
import { useAuthConfig } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { AuthCard, AuthLink } from '../components/AuthCard';
import { Button, ErrorMessage, Field } from '../components/ui';

const DEMO = import.meta.env.VITE_DEMO === 'true';

/** Motivos com que a API devolve a pessoa para cá quando o login com Google não termina */
const GOOGLE_ERRORS: Record<string, string> = {
  'google-cancelado': 'O login com o Google foi cancelado.',
  'google-falhou': 'Não foi possível entrar com o Google. Tente de novo.',
  'conta-bloqueada': 'Esta conta está bloqueada. Fale com um capitão da equipe.',
  'google-use-senha': 'Já existe uma conta com este e-mail. Entre com a sua senha.',
};

export function LoginPage() {
  const { user, signIn } = useAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  const { data: config } = useAuthConfig();
  const [serverError, setServerError] = useState<string | null>(GOOGLE_ERRORS[params.get('erro') ?? ''] ?? null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  // Depois do login, volta para a página que a pessoa tentou abrir
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  if (user) return <Navigate to={from} replace />;

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    try {
      await signIn('/api/auth/login', data);
    } catch (error) {
      setServerError(messageOf(error));
    }
  });

  const fillDemo = (email: string) => {
    setValue('email', email);
    setValue('password', 'robotica123');
  };

  return (
    <AuthCard>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="E-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <Field
          label="Senha"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        {serverError && <ErrorMessage>{serverError}</ErrorMessage>}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Entrando...' : 'Entrar'}
        </Button>
      </form>

      {config?.google && (
        <>
          <p className="my-4 text-center text-xs text-zinc-500">ou</p>
          {/* Navegação de verdade, e não fetch: o login acontece no site do Google */}
          <a
            href={`${API_URL}/api/auth/google?next=${encodeURIComponent(from)}`}
            className="flex w-full items-center justify-center rounded-lg border border-zinc-300 px-3.5 py-2 text-sm font-semibold hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Entrar com o Google
          </a>
        </>
      )}
      {config?.email && (
        <div className="mt-5 flex justify-between">
          <AuthLink to="/criar-conta">Criar conta</AuthLink>
          <AuthLink to="/esqueci-senha">Esqueci a senha</AuthLink>
        </div>
      )}

      {DEMO && (
        <div className="mt-6 rounded-lg bg-orange-50 p-3 text-sm text-orange-900 dark:bg-orange-950 dark:text-orange-200">
          <p className="mb-2 font-semibold">Demonstração (dados fictícios)</p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => fillDemo('capitao@almox.dev')}>
              Entrar como capitão
            </Button>
            <Button type="button" variant="secondary" onClick={() => fillDemo('ana@almox.dev')}>
              Como membro
            </Button>
          </div>
        </div>
      )}
    </AuthCard>
  );
}
