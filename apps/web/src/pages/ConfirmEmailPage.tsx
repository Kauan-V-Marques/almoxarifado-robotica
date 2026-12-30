import { useState } from 'react';
import { useNavigate } from 'react-router';

import { messageOf } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useLinkToken } from '../auth/useLinkToken';
import { AuthCard, AuthLink } from '../components/AuthCard';
import { Button, ErrorMessage } from '../components/ui';

/** Pede um clique: antivírus de e-mail abrem os links sozinhos e gastariam o token. */
export function ConfirmEmailPage() {
  const token = useLinkToken();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : 'Este link está incompleto. Abra-o de novo pelo e-mail.');

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn('/api/auth/confirm-email', { token });
      await navigate('/', { replace: true });
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Confirmar e-mail">
      <div className="flex flex-col gap-4">
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <Button onClick={confirm} disabled={busy || !token}>
          {busy ? 'Confirmando...' : 'Confirmar e entrar'}
        </Button>
        <div className="flex justify-between">
          <AuthLink to="/login">Ir para o login</AuthLink>
          <AuthLink to="/criar-conta">Criar conta de novo</AuthLink>
        </div>
      </div>
    </AuthCard>
  );
}
