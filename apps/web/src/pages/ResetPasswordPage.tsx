import { type NewPasswordForm, newPasswordFormSchema } from '@almox/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { messageOf } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useLinkToken } from '../auth/useLinkToken';
import { AuthCard, AuthLink } from '../components/AuthCard';
import { Button, ErrorMessage, Field } from '../components/ui';

export function ResetPasswordPage() {
  const token = useLinkToken();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(
    token ? null : 'Este link está incompleto. Abra-o de novo pelo e-mail.',
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordForm>({ resolver: zodResolver(newPasswordFormSchema) });

  const onSubmit = handleSubmit(async ({ password }) => {
    setServerError(null);
    try {
      await signIn('/api/auth/reset-password', { token, password });
      await navigate('/', { replace: true });
    } catch (error) {
      setServerError(messageOf(error));
    }
  });

  return (
    <AuthCard title="Criar senha nova">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field
          label="Senha nova"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Field
          label="Repita a senha"
          type="password"
          autoComplete="new-password"
          error={errors.confirmation?.message}
          {...register('confirmation')}
        />
        {serverError && <ErrorMessage>{serverError}</ErrorMessage>}
        <Button type="submit" disabled={isSubmitting || !token}>
          {isSubmitting ? 'Salvando...' : 'Salvar e entrar'}
        </Button>
        <AuthLink to="/esqueci-senha">Pedir outro link</AuthLink>
      </form>
    </AuthCard>
  );
}
