import { type Permission, permissionKeys, PERMISSIONS } from '@almox/shared';
import { useState } from 'react';

import { messageOf } from '../api/errors';
import { useDefaultPermissions, useMembers, useSavePermissions } from '../api/queries';
import { Badge, Card, ErrorMessage, Field, Loading } from '../components/ui';

interface RowProps {
  name: string;
  detail: string;
  blocked?: boolean;
  permissions: Permission[];
  onChange: (permissions: Permission[]) => void;
}

function PermissionRow({ name, detail, blocked, permissions, onChange }: RowProps) {
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-3 font-normal dark:bg-zinc-900">
        <p className="font-medium">
          {name} {blocked && <Badge tone="red">Bloqueado</Badge>}
        </p>
        <p className="text-xs text-zinc-500">{detail}</p>
      </th>
      {permissionKeys.map((permission) => (
        <td key={permission} className="p-0 text-center">
          <label className="flex cursor-pointer items-center justify-center p-3">
            <input
              type="checkbox"
              className="size-5 cursor-pointer accent-orange-600"
              aria-label={`${PERMISSIONS[permission]}: ${name}`}
              checked={permissions.includes(permission)}
              onChange={(event) =>
                onChange(
                  event.target.checked ? [...permissions, permission] : permissions.filter((p) => p !== permission),
                )
              }
            />
          </label>
        </td>
      ))}
    </tr>
  );
}

/** Só capitães: o que cada membro pode ver e fazer. */
export function PermissionsPage() {
  const { data: members, error } = useMembers();
  const { data: defaults } = useDefaultPermissions();
  const save = useSavePermissions();
  const [search, setSearch] = useState('');

  if (error) return <ErrorMessage>Não foi possível carregar as permissões.</ErrorMessage>;
  if (!members || !defaults) return <Loading />;

  const term = search.trim().toLowerCase();
  const shown = members.filter(
    (member) => member.role === 'member' && `${member.name} ${member.email}`.toLowerCase().includes(term),
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-3xl font-bold">Permissões</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Marque o que cada membro pode fazer; salva na hora. Capitães podem tudo e não aparecem aqui. Quem não vê todos os
          estoques vê só os das categorias dele, que você escolhe em Membros.
        </p>
      </div>
      <div className="max-w-sm">
        <Field label="Buscar membro" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {save.error && <ErrorMessage>{messageOf(save.error)}</ErrorMessage>}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-100 text-xs text-zinc-600 dark:text-zinc-400 dark:bg-zinc-800/50">
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-zinc-100 px-4 py-2 dark:bg-zinc-800">
                  Membro
                </th>
                {permissionKeys.map((permission) => (
                  <th key={permission} scope="col" className="min-w-20 px-1 py-2 text-center align-bottom font-medium">
                    {PERMISSIONS[permission]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {term === '' && (
                <PermissionRow
                  name="Contas novas"
                  detail="com o que toda conta nova começa"
                  permissions={defaults.permissions}
                  onChange={(permissions) => save.mutate({ id: null, permissions })}
                />
              )}
              {shown.map((member) => (
                <PermissionRow
                  key={member.id}
                  name={member.name}
                  detail={member.email}
                  blocked={member.blocked}
                  permissions={member.permissions}
                  onChange={(permissions) => save.mutate({ id: member.id, permissions })}
                />
              ))}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && (
          <p className="p-4 text-sm text-zinc-500">{term ? 'Nenhum membro encontrado.' : 'Ainda não há membros.'}</p>
        )}
      </Card>
    </div>
  );
}
