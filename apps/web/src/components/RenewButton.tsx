import { type Loan, renewSchema } from '@almox/shared';
import { type FormEvent, useState } from 'react';

import { messageOf } from '../api/errors';
import { useRenewLoan } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { dateIn, daysUntil } from './deadline';
import { showToast } from './toast';
import { Button, ErrorMessage, Field, formatDate, Modal } from './ui';

const MAX_DAYS = 60;

/** Fica com a peça por mais tempo. Só aparece para quem está com ela e para os capitães. */
export function RenewButton({ loan, className }: { loan: Loan; className?: string }) {
  const { user, can } = useAuth();
  const [asking, setAsking] = useState(false);
  const [days, setDays] = useState('');
  const [invalid, setInvalid] = useState<string>();
  const renew = useRenewLoan();

  if (!can('borrow') || (user?.role !== 'captain' && user?.id !== loan.user.id)) return null;

  const parsed = renewSchema.safeParse({ days });
  const newDate = parsed.success ? dateIn(parsed.data.days) : null;

  const open = () => {
    // Uma semana além do que já tem
    setDays(String(Math.min(MAX_DAYS, Math.max(0, daysUntil(loan.dueAt)) + 7)));
    setInvalid(undefined);
    renew.reset();
    setAsking(true);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!parsed.success) return setInvalid(parsed.error.issues[0]!.message);
    renew
      .mutateAsync({ id: loan.id, days: parsed.data.days })
      .then((renewed) => {
        setAsking(false);
        showToast(`Novo prazo: ${formatDate(renewed.dueAt)}`, 'renew');
      })
      // a mensagem da API aparece pelo renew.error
      .catch(() => undefined);
  };

  return (
    <>
      <Button variant="secondary" className={className} onClick={open}>
        Mais prazo
      </Button>
      {asking && (
        <Modal title={`Mais prazo para ${loan.component.name}`} onClose={() => setAsking(false)}>
          <form onSubmit={submit} className="flex flex-col gap-3 text-left font-normal" noValidate>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {user?.id !== loan.user.id && <>Com {loan.user.name}. </>}O prazo atual é {formatDate(loan.dueAt)}.
            </p>
            <Field
              label="Devolver daqui a quantos dias?"
              type="number"
              min={1}
              max={MAX_DAYS}
              value={days}
              onChange={(event) => {
                setDays(event.target.value);
                setInvalid(undefined);
              }}
              error={invalid}
            />
            {newDate && <p className="text-sm font-medium">Novo prazo: {formatDate(newDate)}</p>}
            {renew.error && <ErrorMessage>{messageOf(renew.error)}</ErrorMessage>}
            <Button type="submit" disabled={renew.isPending}>
              Confirmar novo prazo
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
