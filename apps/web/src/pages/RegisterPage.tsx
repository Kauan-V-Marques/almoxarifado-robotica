import { type RegisterInput, registerSchema } from '@almox/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { post } from '../api/client';
import { messageOf } from '../api/errors';
import { AuthCard, AuthLink, EmailSent } from '../components/AuthCard';
import { Button, ErrorMessage, Field } from '../components/ui';

export function RegisterPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    try {
      await post('/api/auth/register', data);
      setSentTo(data.email);
    } catch (error) {
      setServerError(messageOf(error));
    }
  });

  if (sentTo) {
    return (
      <AuthCard title="Confirme seu e-mail">
        <EmailSent>Enviamos um link para {sentTo}. Abra-o para terminar de criar a conta.</EmailSent>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Criar conta">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="Nome" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <Field label="E-mail" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <Field
          label="Senha"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <p className="text-xs text-zinc-500">Pelo menos 8 caracteres, com letra e número.</p>
        {serverError && <ErrorMessage>{serverError}</ErrorMessage>}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Enviando...' : 'Criar conta'}
        </Button>
        <AuthLink to="/login">Já tenho conta</AuthLink>
      </form>
    </AuthCard>
  );
}
