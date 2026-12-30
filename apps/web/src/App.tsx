import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router';

import { ApiRequestError } from './api/client';
import { AuthProvider } from './auth/AuthContext';
import { Layout, RequireAuth, RequireCaptain } from './components/Layout';
import { NewVersionNotice } from './components/NewVersionNotice';
import { ComponentsPage } from './pages/ComponentsPage';
import { ConfirmEmailPage } from './pages/ConfirmEmailPage';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoansPage } from './pages/LoansPage';
import { LoginPage } from './pages/LoginPage';
import { MembersPage } from './pages/MembersPage';
import { PermissionsPage } from './pages/PermissionsPage';
import { ProjectPage } from './pages/ProjectPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';

export const routes = [
  { path: '/login', element: <LoginPage /> },
  { path: '/criar-conta', element: <RegisterPage /> },
  { path: '/confirmar-email', element: <ConfirmEmailPage /> },
  { path: '/esqueci-senha', element: <ForgotPasswordPage /> },
  { path: '/redefinir-senha', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'componentes', element: <ComponentsPage /> },
          { path: 'emprestimos', element: <LoansPage /> },
          { path: 'projetos', element: <ProjectsPage /> },
          { path: 'projetos/:id', element: <ProjectPage /> },
          {
            element: <RequireCaptain />,
            children: [
              { path: 'membros', element: <MembersPage /> },
              { path: 'permissoes', element: <PermissionsPage /> },
            ],
          },
        ],
      },
    ],
  },
];

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Erros 4xx (permissão, validação) não adianta repetir
        retry: (count, error) => !(error instanceof ApiRequestError && error.status < 500) && count < 2,
      },
    },
  });
}

const router = createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });
const queryClient = createQueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
        <NewVersionNotice />
      </AuthProvider>
    </QueryClientProvider>
  );
}
