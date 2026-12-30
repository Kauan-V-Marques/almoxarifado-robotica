import { type Member, type NewMemberInput, newMemberSchema } from '@almox/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Tags, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { ApiRequestError } from '../api/client';
import { messageOf } from '../api/errors';
import { useCreateMember, useDeleteMember, useMembers, useStocks, useUpdateMember } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { FilterChips } from '../components/FilterChips';
import { Badge, Button, Card, ErrorMessage, Field, Loading, Modal } from '../components/ui';

type Action = 'promote' | 'demote' | 'block' | 'delete';

const CONFIRM: Record<Action, { title: string; text: string; button: string }> = {
  promote: {
    title: 'Tornar capitão',
    text: 'poderá cadastrar peças, criar estoques e administrar as contas da equipe, como você.',
    button: 'Tornar capitão',
  },
  demote: {
    title: 'Tirar de capitão',
    text: 'volta a ser membro: só pega e devolve as próprias peças.',
    button: 'Tirar de capitão',
  },
  block: {
    title: 'Bloquear conta',
    text: 'sai na hora e não consegue mais entrar. Você pode desbloquear quando quiser.',
    button: 'Bloquear',
  },
  delete: {
    title: 'Apagar conta',
    text: 'perde a conta, e isso não pode ser desfeito. Para impedir que volte com o mesmo e-mail, prefira bloquear.',
    button: 'Apagar conta',
  },
};

function ConfirmDialog({ member, action, onClose }: { member: Member; action: Action; onClose: () => void }) {
  const update = useUpdateMember();
  const remove = useDeleteMember();
  const { title, text, button } = CONFIRM[action];
  const error = update.error ?? remove.error;

  const confirm = () => {
    const options = { onSuccess: onClose };
    if (action === 'delete') remove.mutate(member.id, options);
    else if (action === 'block') update.mutate({ id: member.id, data: { blocked: true } }, options);
    else update.mutate({ id: member.id, data: { role: action === 'promote' ? 'captain' : 'member' } }, options);
  };

  return (
    <Modal title={title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <p>
          <strong>{member.name}</strong> ({member.email}) {text}
        </p>
        {error && <ErrorMessage>{messageOf(error)}</ErrorMessage>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant={action === 'promote' || action === 'demote' ? 'primary' : 'danger'}
            onClick={confirm}
            disabled={update.isPending || remove.isPending}
          >
            {button}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Em que categorias da equipe a pessoa está: as mesmas dos estoques. */
function StocksForm({ member, onClose }: { member: Member; onClose: () => void }) {
  const { data: stocks = [] } = useStocks();
  const update = useUpdateMember();
  const [selected, setSelected] = useState(() => member.stocks.map((stock) => stock.id));

  return (
    <Modal title={`Categorias de ${member.name}`} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <div className="flex max-h-72 flex-col overflow-y-auto">
          {stocks.map((stock) => (
            <label key={stock.id} className="flex items-center gap-2 py-1.5">
              <input
                type="checkbox"
                className="size-4 accent-orange-600"
                checked={selected.includes(stock.id)}
                onChange={(event) =>
                  setSelected(event.target.checked ? [...selected, stock.id] : selected.filter((id) => id !== stock.id))
                }
              />
              {stock.name}
            </label>
          ))}
        </div>
        {update.error && <ErrorMessage>{messageOf(update.error)}</ErrorMessage>}
        <Button
          disabled={update.isPending}
          onClick={() => update.mutate({ id: member.id, data: { stockIds: selected } }, { onSuccess: onClose })}
        >
          Salvar
        </Button>
      </div>
    </Modal>
  );
}

function MemberRow({ member, onAction }: { member: Member; onAction: (action: Action | 'stocks') => void }) {
  const { user } = useAuth();
  const update = useUpdateMember();
  const isSelf = member.id === user?.id;

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <div>
        <p className="font-medium">
          {member.name} {isSelf && <span className="font-normal text-zinc-500">(você)</span>}
        </p>
        <p className="text-zinc-500">{member.email}</p>
        <p className="mt-1 flex flex-wrap gap-1">
          {member.stocks.map((stock) => (
            <Badge key={stock.id} tone="gray">
              {stock.name}
            </Badge>
          ))}
        </p>
        {member.openLoans > 0 && <p className="text-zinc-500">{member.openLoans} empréstimo(s) em aberto</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {member.blocked && <Badge tone="red">Bloqueado</Badge>}
        <Badge tone={member.role === 'captain' ? 'orange' : 'gray'}>
          {member.owner ? 'Capitão principal' : member.role === 'captain' ? 'Capitão' : 'Membro'}
        </Badge>
        <Button variant="secondary" onClick={() => onAction('stocks')}>
          <Tags size={16} /> Categorias
        </Button>
        {!isSelf && !member.owner && (
          <>
            <Button variant="secondary" onClick={() => onAction(member.role === 'captain' ? 'demote' : 'promote')}>
              {member.role === 'captain' ? 'Tirar de capitão' : 'Tornar capitão'}
            </Button>
            {member.blocked ? (
              <Button
                variant="secondary"
                disabled={update.isPending}
                onClick={() => update.mutate({ id: member.id, data: { blocked: false } })}
              >
                Desbloquear
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => onAction('block')}>
                Bloquear
              </Button>
            )}
            <Button variant="ghost" aria-label={`Apagar ${member.name}`} onClick={() => onAction('delete')}>
              <Trash2 size={16} />
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

export function MembersPage() {
  const [pending, setPending] = useState<{ member: Member; action: Action | 'stocks' } | null>(null);
  const [filter, setFilter] = useState<number | 'sem' | null>(null);
  const { data: stocks = [] } = useStocks();
  const { data, isLoading } = useMembers();
  const create = useCreateMember();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NewMemberInput, unknown, z.output<typeof newMemberSchema>>({
    resolver: zodResolver(newMemberSchema),
    defaultValues: { role: 'member' },
  });

  const onSubmit = handleSubmit(async (member) => {
    try {
      await create.mutateAsync(member);
      reset({ name: '', email: '', password: '', role: 'member' });
    } catch {
      // a mensagem da API aparece pelo create.error
    }
  });

  const inFilter = (member: Member, value: typeof filter) =>
    value === null || (value === 'sem' ? member.stocks.length === 0 : member.stocks.some((s) => s.id === value));
  const shown = (data ?? []).filter((member) => inFilter(member, filter));
  const option = (value: typeof filter, name: string) => ({
    value,
    name: `${name} (${(data ?? []).filter((member) => inFilter(member, value)).length})`,
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">Membros</h1>
      <FilterChips
        label="Categoria"
        value={filter}
        onChange={setFilter}
        options={[option(null, 'Todos'), ...stocks.map((s) => option(s.id, s.name)), option('sem', 'Sem categoria')]}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <Card title={data ? `Contas (${shown.length})` : 'Contas'}>
          {data && shown.length === 0 && <p className="p-4 text-sm text-zinc-500">Ninguém nesta categoria.</p>}
          {isLoading ? (
            <Loading />
          ) : (
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {shown.map((member) => (
                <MemberRow key={member.id} member={member} onAction={(action) => setPending({ member, action })} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Cadastrar membro">
          <form onSubmit={onSubmit} className="flex flex-col gap-3 p-4" noValidate>
            <Field label="Nome" error={errors.name?.message} {...register('name')} />
            <Field label="E-mail" type="email" error={errors.email?.message} {...register('email')} />
            <Field
              label="Senha inicial"
              type="password"
              autoComplete="new-password"
              error={errors.password?.message}
              {...register('password')}
            />
            {create.error && <ErrorMessage>{(create.error as ApiRequestError).message}</ErrorMessage>}
            {create.isSuccess && <p className="text-sm text-emerald-700 dark:text-emerald-400">Membro cadastrado.</p>}
            <Button type="submit" disabled={isSubmitting}>
              Cadastrar
            </Button>
          </form>
        </Card>
      </div>
      {pending?.action === 'stocks' && <StocksForm member={pending.member} onClose={() => setPending(null)} />}
      {pending && pending.action !== 'stocks' && (
        <ConfirmDialog member={pending.member} action={pending.action} onClose={() => setPending(null)} />
      )}
    </div>
  );
}
