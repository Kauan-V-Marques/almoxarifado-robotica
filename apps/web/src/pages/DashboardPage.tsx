import { shortagesOf } from '@almox/shared';

import { useDashboard, useProjects, useReturnLoan, useStocks } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { Drawers } from '../components/Drawers';
import { showToast } from '../components/toast';
import { ShortageNotice } from '../projects/ShortageNotice';
import { Badge, Button, Card, ErrorMessage, formatDate, Loading } from '../components/ui';

export function DashboardPage() {
  const { user, can } = useAuth();
  const { data, isLoading, error } = useDashboard();
  const returnLoan = useReturnLoan();
  const { data: stocks = [] } = useStocks();
  const { data: projects = [] } = useProjects(can('viewProjects') || can('editProjects'));

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorMessage>Não foi possível carregar o painel.</ErrorMessage>;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Olá, {user?.name.split(' ')[0]}</h1>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:flex sm:flex-wrap sm:gap-x-10">
        {(
          [
            ['tipos de componente', data.components],
            ['unidades disponíveis', data.itemsInStock],
            ['empréstimos em aberto', data.openLoans],
            ['abaixo do mínimo', data.lowStock.length],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end sm:justify-start sm:flex-row-reverse sm:items-baseline sm:gap-2">
            <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
            <dd className="font-display text-3xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      <Drawers stocks={stocks} lowStock={data.lowStock} />

      <ShortageNotice shortages={shortagesOf(projects)} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Meus empréstimos">
          {data.myLoans.length === 0 ? (
            <p className="p-4 text-sm text-zinc-500">Você não está com nada emprestado.</p>
          ) : (
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {data.myLoans.map((loan) => (
                <li key={loan.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <p className="font-medium">
                      {loan.quantity}× {loan.component.name}
                    </p>
                    <p className="text-zinc-500">
                      Devolver até {formatDate(loan.dueAt)} {loan.overdue && <Badge tone="red">Atrasado</Badge>}
                    </p>
                  </div>
                  <Button variant="secondary" onClick={() => returnLoan.mutate(loan.id, { onSuccess: () => showToast('Devolução registrada') })} disabled={returnLoan.isPending}>
                    Devolver
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Repor estoque">
          {data.lowStock.length === 0 ? (
            <p className="p-4 text-sm text-zinc-500">Tudo acima do estoque mínimo.</p>
          ) : (
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {data.lowStock.map((c) => (
                <li key={c.id} className="flex items-center justify-between px-4 py-3 text-sm">
                  <span>
                    {c.name} <span className="text-zinc-500">{c.stockName}</span>
                  </span>
                  <Badge tone="orange">
                    Restam {c.available}, mínimo {c.minQuantity}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {can('viewAllLoans') && (
          <Card title="Empréstimos atrasados">
            {data.overdueLoans.length === 0 ? (
              <p className="p-4 text-sm text-zinc-500">Nenhum atraso.</p>
            ) : (
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {data.overdueLoans.map((loan) => (
                  <li key={loan.id} className="px-4 py-3 text-sm">
                    <p className="font-medium">
                      {loan.user.name}: {loan.quantity}× {loan.component.name}
                    </p>
                    <p className="text-red-600 dark:text-red-400">Venceu em {formatDate(loan.dueAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
