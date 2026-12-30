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
  Project,
  ProjectInput,
  ProjectItemInput,
  ProjectItemUpdate,
  Stock,
  StockInput,
  StorageUsage,
} from '@almox/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createExample } from '../projects/example';
import { api, ApiRequestError, del, getBlob, patch, post, put, upload } from './client';

export type LoanStatus = 'open' | 'overdue' | 'returned';

export const keys = {
  components: (search: string, category: Category | '', stockId: number | null) =>
    ['components', search, category, stockId] as const,
  stocks: ['stocks'] as const,
  loans: (status: LoanStatus) => ['loans', status] as const,
  dashboard: ['dashboard'] as const,
  projects: ['projects'] as const,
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
    // Enquanto a pessoa digita, a lista anterior continua na tela; noutro estoque ou categoria ela não vale
    placeholderData: (previous, query) =>
      query?.queryKey[2] === category && query.queryKey[3] === stockId ? previous : undefined,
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
    Promise.all(['components', 'loans', 'dashboard', 'stocks', 'projects'].map((key) => client.invalidateQueries({ queryKey: [key] })));
}

export function useSaveComponent() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ComponentInput }) =>
      id ? put<ComponentItem>(`/api/components/${id}`, data) : post<ComponentItem>('/api/components', data),
    onSuccess: invalidate,
  });
}

export function useSavePhoto() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    /** `photo` null tira a foto */
    mutationFn: ({ id, photo }: { id: number; photo: Blob | null }) =>
      photo
        ? upload<ComponentItem>(`/api/components/${id}/photo`, photo, 'PUT')
        : api<ComponentItem>(`/api/components/${id}/photo`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export const usePhoto = (componentId: number, photoId: number | null, enabled = true) =>
  useQuery({
    queryKey: ['photo', photoId],
    queryFn: () => getBlob(`/api/components/${componentId}/photo/${photoId}`),
    enabled: enabled && photoId !== null,
    staleTime: Infinity,
  });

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

/** Outra pessoa já registrou a devolução: a lista na tela está velha */
const isStale = (error: unknown) => error instanceof ApiRequestError && [404, 422].includes(error.status);

export function useRenewLoan() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    mutationFn: ({ id, days }: { id: number; days: number }) => post<Loan>(`/api/loans/${id}/renew`, { days }),
    onSuccess: invalidate,
    onError: (error) => (isStale(error) ? invalidate() : undefined),
  });
}

export function useReturnLoan() {
  const invalidate = useInvalidateInventory();
  return useMutation({
    /** Sem `quantity`, devolve tudo */
    mutationFn: ({ id, quantity }: { id: number; quantity?: number }) =>
      post<Loan>(`/api/loans/${id}/return`, quantity === undefined ? undefined : { quantity }),
    onSuccess: invalidate,
    onError: (error) => (isStale(error) ? invalidate() : undefined),
  });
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

// ---------- Projetos ----------

export const useProjects = (enabled = true) =>
  useQuery({ queryKey: keys.projects, queryFn: () => api<Project[]>('/api/projects'), enabled });

export const useProject = (id: number) =>
  useQuery({ queryKey: [...keys.projects, id], queryFn: () => api<Project>(`/api/projects/${id}`) });

export const useStorage = () =>
  useQuery({ queryKey: [...keys.projects, 'storage'], queryFn: () => api<StorageUsage>('/api/projects/storage') });

/** A peça posta num projeto muda o que falta nos outros: recarrega todos */
function useProjectMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    // A resposta já traz o projeto como ficou; o resto recarrega por trás, sem segurar a tela
    onSuccess: (result) => {
      const project = result as Project | undefined;
      if (project?.items) client.setQueryData([...keys.projects, project.id], project);
    },
    onSettled: () => void client.invalidateQueries({ queryKey: keys.projects }),
  });
}

const sendFile = (id: number, file: Blob, name: string, kind: 'image' | 'file') =>
  upload<Project>(`/api/projects/${id}/files?${new URLSearchParams({ name, kind })}`, file);

export const useSaveProject = () =>
  useProjectMutation(({ id, data }: { id?: number; data: ProjectInput }) =>
    id ? put<Project>(`/api/projects/${id}`, data) : post<Project>('/api/projects', data),
  );

export const useCreateExample = () => useProjectMutation(() => createExample());

export const useDeleteProject = () => useProjectMutation((id: number) => del(`/api/projects/${id}`));

export const useAddItem = (id: number) =>
  useProjectMutation((item: ProjectItemInput) => post<Project>(`/api/projects/${id}/items`, item));

export const useUpdateItem = (id: number) =>
  useProjectMutation(({ itemId, data }: { itemId: number; data: ProjectItemUpdate }) =>
    put<Project>(`/api/projects/${id}/items/${itemId}`, data),
  );

export const useRemoveItem = (id: number) =>
  useProjectMutation((itemId: number) => api<Project>(`/api/projects/${id}/items/${itemId}`, { method: 'DELETE' }));

export const useUploadFile = () =>
  useProjectMutation(({ id, file, name, kind }: { id: number; file: Blob; name: string; kind: 'image' | 'file' }) =>
    sendFile(id, file, name, kind),
  );

export const useRemoveFile = (id: number) =>
  useProjectMutation((fileId: number) => api<Project>(`/api/projects/${id}/files/${fileId}`, { method: 'DELETE' }));

/** Foto ou STL. O conteúdo de um arquivo não muda: fica guardado enquanto a aba estiver aberta */
export const useFileView = (projectId: number, fileId: number | null) =>
  useQuery({
    queryKey: ['file', fileId],
    queryFn: () => getBlob(`/api/projects/${projectId}/files/${fileId}/view`),
    enabled: fileId !== null,
    staleTime: Infinity,
  });
