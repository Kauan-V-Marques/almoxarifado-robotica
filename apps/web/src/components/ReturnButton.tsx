import type { Loan } from '@almox/shared';
import { type FormEvent, useState } from 'react';

import { messageOf } from '../api/errors';
import { useReturnLoan } from '../api/queries';
import { showToast } from './toast';
import { Button, Field, Modal } from './ui';

/** Uma unidade volta com um clique; com mais, pergunta quantas estão voltando. */
export function ReturnButton({ loan, children, className }: { loan: Loan; children: string; className?: string }) {
  const [asking, setAsking] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [invalid, setInvalid] = useState(false);
  const returnLoan = useReturnLoan();

  const send = (amount?: number) => {
    const left = loan.quantity - (amount ?? loan.quantity);
    returnLoan
      .mutateAsync({ id: loan.id, quantity: amount })
      .then(() => {
        setAsking(false);
        showToast(left > 0 ? `Devolução registrada. Falta devolver ${left}.` : 'Devolução registrada', 'return');
      })
      .catch((error: unknown) => showToast(`A devolução não foi registrada. ${messageOf(error)}`, 'error'));
  };

  const open = () => {
    setQuantity(String(loan.quantity));
    setInvalid(false);
    setAsking(true);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(quantity);
    if (!Number.isInteger(amount) || amount < 1 || amount > loan.quantity) return setInvalid(true);
    send(amount === loan.quantity ? undefined : amount);
  };

  return (
    <>
      <Button
        variant="secondary"
        className={className}
        onClick={loan.quantity === 1 ? () => send() : open}
        disabled={returnLoan.isPending}
      >
        {children}
      </Button>
      {asking && (
        <Modal title={`Devolver ${loan.component.name}`} onClose={() => setAsking(false)}>
          <form onSubmit={submit} className="flex flex-col gap-3 text-left font-normal" noValidate>
            <Field
              label={`Quantas estão voltando? (de ${loan.quantity})`}
              type="number"
              min={1}
              max={loan.quantity}
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
                setInvalid(false);
              }}
              error={invalid ? `Use um número de 1 a ${loan.quantity}` : undefined}
            />
            <p className="text-sm text-zinc-600 dark:text-zinc-400">O que não voltar continua emprestado, com o mesmo prazo.</p>
            <Button type="submit" disabled={returnLoan.isPending}>
              Confirmar devolução
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
