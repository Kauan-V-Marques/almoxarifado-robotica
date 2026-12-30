import type { Loan } from '@almox/shared';

import { messageOf } from '../api/errors';
import { useReturnLoan } from '../api/queries';
import { showToast } from './toast';
import { Button } from './ui';

export function ReturnButton({ loan, children, className }: { loan: Loan; children: string; className?: string }) {
  const returnLoan = useReturnLoan();
  const send = () =>
    returnLoan.mutateAsync(loan.id).then(
      () => showToast('Devolução registrada'),
      (error: unknown) => showToast(`A devolução não foi registrada. ${messageOf(error)}`, 'error'),
    );
  return (
    <Button variant="secondary" className={className} onClick={send} disabled={returnLoan.isPending}>
      {children}
    </Button>
  );
}
