import type {
  AuthConfig,
  Category,
  ComponentInput,
  ComponentItem,
  Dashboard,
  ImportInput,
  ImportResult,
  ImportRow,
  Loan,
  LoanInput,
  Member,
  MemberUpdate,
  NewMemberInput,
  Permission,
  Stock,
  StockInput,
} from '@almox/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, del, patch, post, put } from './client';

export type LoanStatus = 'open' | 'overdue' | 'returned';

export const keys = {
  components: (search: string, category: Category | '', stockId: number | null) =>
    ['components', search, category, stockId] as const,
  stocks: ['stocks'] as const,
  loans: (status: LoanStatus) => ['loans', status] as const,
  dashboard: ['dashboard'] as const,
  members: ['members'] as const,
  defaultPermissions: ['default-permissions'] as const,
  authConfig: ['auth-config'] as const,
};

/** Quais formas de entrar estão ligadas no servidor (Google, e-mail) */
export const useAuthConfig = () =>
  useQuery({ queryKey: keys.authConfig, queryFn: () => api<AuthConfig>('/api/auth/config'), staleTime: Infinity });

export function useComponents(search = '', category: Category | '' = '', stockId: number | null = null) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (category) params.set('category', category);
  if (stockId) params.set('stockId', String(stockId));
  return useQuery({
    queryKey: keys.components(search, category, stockId),
    queryFn: () => api<ComponentItem[]>(`/api/components?${params}`),
  });
}

export const useStocks = () => useQuery({ queryKey: keys.stocks, queryFn: () => api<Stock[]>('/api/stocks') });

export const useLoans = (status: LoanStatus) =>
  useQuery({ queryKey: keys.loans(status), queryFn: () => api<Loan[]>(`/api/loans?status=${status}`) });

export const useDashboard = () =>
  useQuery({ queryKey: keys.dashboard, queryFn: () => api<Dashboard>('/api/dashboard') });

export const useMembers = () => useQuery({ queryKey: keys.members, queryFn: () => api<Member[]>('/api/members') });

/** Depois de qualquer alteração, estoque, empréstimos e painel são recarregados */
function useInvalidateInventory() {
  const client = useQueryClient();
  return () =>
    Promise.all(['components', 'loans', 'dashboard', 'stocks'].map((key) => client.invalidateQueries({ queryKey: [key] })));
}

export function useSaveComponent() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ComponentInput }) =>
      id ? put<ComponentItem>(`/api/components/${id}`, data) : post<ComponentItem>('/api/components', data),
    onSuccess: invalidate,
  });
}

/** O que aconteceria com cada linha, sem gravar; confere de novo quando as linhas mudam */
export const useImportPreview = (rows: ImportRow[]) =>
  useQuery({
    queryKey: ['import-preview', rows],
    queryFn: () => post<ImportResult>('/api/components/import', { rows, dryRun: true } satisfies ImportInput),
    enabled: rows.length > 0,
    placeholderData: (previous) => previous,
    // O estoque pode mudar entre uma conferência e outra: nada fica guardado
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

export function useImportComponents() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: (data: ImportInput) => post<ImportResult>('/api/components/import', data),
    onSuccess: invalidate,
  });
}

export function useBorrow() {
  const invalidate = useInvalidateInventory();
  return useMutation({ mutationFn: (data: LoanInput) => post<Loan>('/api/loans', data), onSuccess: invalidate });
}

export function useReturnLoan() {
  const invalidate = useInvalidateInventory();
  return useMutation({ mutationFn: (id: number) => post<Loan>(`/api/loans/${id}/return`), onSuccess: invalidate });
}

export function useSaveStock() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: StockInput }) =>
      id ? put<Stock>(`/api/stocks/${id}`, data) : post<Stock>('/api/stocks', data),
    onSuccess: invalidate,
  });
}

export function useDeleteStock() {
  const invalidate = useInvalidateInventory();
  return useMutation({ mutationFn: (id: number) => del(`/api/stocks/${id}`), onSuccess: invalidate });
}

export function useUpdateMember() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: MemberUpdate }) => patch<Member>(`/api/members/${id}`, data),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.members }),
  });
}

export const useDefaultPermissions = () =>
  useQuery({
    queryKey: keys.defaultPermissions,
    queryFn: () => api<{ permissions: Permission[] }>('/api/members/default-permissions'),
  });

/** Salva ao clicar: a tela muda na hora e volta atrás se a API recusar. `id` null = contas novas. */
export function useSavePermissions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, permissions }: { id: number | null; permissions: Permission[] }) =>
      id === null
        ? put('/api/members/default-permissions', { permissions })
        : patch(`/api/members/${id}`, { permissions } satisfies MemberUpdate),
    // Em fila: dois cliques seguidos chegam à API na ordem em que foram dados
    scope: { id: 'permissions' },
    onMutate: async ({ id, permissions }) => {
      await Promise.all([keys.members, keys.defaultPermissions].map((queryKey) => client.cancelQueries({ queryKey })));
      if (id === null) client.setQueryData(keys.defaultPermissions, { permissions });
      else {
        client.setQueryData<Member[]>(keys.members, (members) =>
          members?.map((member) => (member.id === id ? { ...member, permissions } : member)),
        );
      }
    },
    onError: () =>
      Promise.all([keys.members, keys.defaultPermissions].map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

export function useDeleteMember() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => del(`/api/members/${id}`),
    onSuccess: () => Promise.all([keys.members, ['loans']].map((key) => client.invalidateQueries({ queryKey: key }))),
  });
}

export function useCreateMember() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: NewMemberInput) => post<Member>('/api/members', data),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.members }),
  });
}
