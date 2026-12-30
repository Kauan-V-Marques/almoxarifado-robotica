import { useState } from 'react';

import { type LoanStatus, useLoans } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { DeadlineTrack } from '../components/DeadlineTrack';
import { RenewButton } from '../components/RenewButton';
import { ReturnButton } from '../components/ReturnButton';
import { Badge, Card, ErrorMessage, formatDate, Loading } from '../components/ui';

const TABS: { value: LoanStatus; label: string }[] = [
  { value: 'open', label: 'Em aberto' },
  { value: 'overdue', label: 'Atrasados' },
  { value: 'returned', label: 'Devolvidos' },
];

export function LoansPage() {
  const { user, can } = useAuth();
  const [status, setStatus] = useState<LoanStatus>('open');
  const { data, isLoading, error } = useLoans(status);
  const seesAll = can('viewAllLoans');

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{seesAll ? 'Empréstimos da equipe' : 'Meus empréstimos'}</h1>

      <div role="tablist" aria-label="Situação" className="flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            role="tab"
            aria-selected={status === tab.value}
            onClick={() => setStatus(tab.value)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              status === tab.value
                ? 'bg-mat text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card>
        {isLoading && <Loading />}
        {error && <ErrorMessage>Não foi possível carregar os empréstimos.</ErrorMessage>}
        {data && data.length === 0 && <p className="p-6 text-sm text-zinc-500">Nada por aqui.</p>}
        {data && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="stack-table w-full text-left text-sm">
              <thead className="bg-zinc-100 text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-800/50">
                <tr>
                  <th className="px-4 py-2">Componente</th>
                  {seesAll && <th className="px-4 py-2">Membro</th>}
                  <th className="px-4 py-2">Finalidade</th>
                  <th className="px-4 py-2">Retirada</th>
                  <th className="px-4 py-2">Prazo</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {data.map((loan) => (
                  <tr key={loan.id}>
                    <td data-wide className="px-4 py-3 font-medium">
                      {loan.quantity}× {loan.component.name}
                      <p className="text-xs font-normal text-zinc-500">{loan.component.stockName}</p>
                    </td>
                    {seesAll && <td data-label="Membro" className="px-4 py-3">{loan.user.name}</td>}
                    <td data-label="Finalidade" className="px-4 py-3">{loan.purpose}</td>
                    <td data-label="Retirada" className="px-4 py-3">{formatDate(loan.borrowedAt)}</td>
                    <td data-label="Prazo" className="px-4 py-3">
                      {formatDate(loan.dueAt)} {loan.overdue && <Badge tone="red">Atrasado</Badge>}
                      {loan.returnedAt && <Badge tone="green">Devolvido {formatDate(loan.returnedAt)}</Badge>}
                      {loan.renewals > 0 && <p className="text-xs text-zinc-500">Prazo estendido {loan.renewals}×</p>}
                      {!loan.returnedAt && <DeadlineTrack loan={loan} />}
                    </td>
                    <td data-wide className="px-4 py-3 text-right">
                      {!loan.returnedAt && (
                        <div className="flex flex-wrap justify-end gap-2">
                          <RenewButton loan={loan} className="max-sm:flex-1" />
                          {(loan.user.id === user?.id || can('returnAnyLoan')) && (
                            <ReturnButton loan={loan} className="max-sm:flex-1">Registrar devolução</ReturnButton>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
