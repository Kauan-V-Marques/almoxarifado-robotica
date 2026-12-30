import type {
  AuthConfig,
  Category,
  ComponentInput,
  ComponentItem,
  Dashboard,
  Loan,
  LoanInput,
  Member,
  MemberUpdate,
  NewMemberInput,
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
