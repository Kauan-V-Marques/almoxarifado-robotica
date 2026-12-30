import { type ForgotPasswordInput, forgotPasswordSchema } from '@almox/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { post } from '../api/client';
import { messageOf } from '../api/errors';
import { AuthCard, AuthLink, EmailSent } from '../components/AuthCard';
import { Button, ErrorMessage, Field } from '../components/ui';

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    try {
      await post('/api/auth/forgot-password', data);
      setSentTo(data.email);
    } catch (error) {
      setServerError(messageOf(error));
    }
  });

  if (sentTo) {
    return (
      <AuthCard title="Veja seu e-mail">
        <EmailSent>Se houver uma conta com {sentTo}, enviamos um link para criar uma senha nova.</EmailSent>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Esqueci a senha">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="E-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        {serverError && <ErrorMessage>{serverError}</ErrorMessage>}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Enviando...' : 'Enviar link'}
        </Button>
        <AuthLink to="/login">Voltar para o login</AuthLink>
      </form>
    </AuthCard>
  );
}
