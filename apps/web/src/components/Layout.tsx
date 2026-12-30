import { Bot, Boxes, ClipboardList, LayoutDashboard, LogOut, ShieldCheck, Users } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router';

import { useAuth } from '../auth/AuthContext';
import { SidebarCircuit } from './SidebarCircuit';
import { type NavItem, TrackNav } from './TrackNav';
import { Loading } from './ui';

/** Só deixa passar quem está logado; quem não está vai para o login e volta depois para o mesmo endereço. */
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

export function RequireCaptain() {
  const { user } = useAuth();
  return user?.role === 'captain' ? <Outlet /> : <Navigate to="/" replace />;
}

export function Layout() {
  const { user, can, logout } = useAuth();
  const isCaptain = user?.role === 'captain';
  const items: NavItem[] = [
    { to: '/', label: 'Painel', icon: LayoutDashboard },
    { to: '/componentes', label: 'Componentes', icon: Boxes },
    { to: '/emprestimos', label: 'Empréstimos', icon: ClipboardList },
    ...(can('viewProjects') || can('editProjects') ? [{ to: '/projetos', label: 'Projetos', icon: Bot }] : []),
    ...(isCaptain
      ? [
          { to: '/membros', label: 'Membros', icon: Users },
          { to: '/permissoes', label: 'Permissões', icon: ShieldCheck },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen lg:pl-60">
      <header className="bg-mat text-white lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2 lg:block lg:px-5 lg:pt-7 lg:pb-6">
          <p className="font-display text-lg leading-tight font-bold lg:text-2xl">Almoxarifado da Equipe</p>
          <div className="flex items-center gap-2 text-sm lg:hidden">
            <span className="text-right leading-tight text-white/80">{user?.name.split(' ')[0]}</span>
            <button onClick={logout} aria-label="Sair" className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white">
              <LogOut size={18} />
            </button>
          </div>
        </div>
        <TrackNav items={items} />
        <SidebarCircuit />
        <div className="hidden items-center justify-between gap-2 p-5 text-sm lg:flex">
          <span className="min-w-0">
            <span className="block truncate font-semibold">{user?.name}</span>
            <span className="text-white/75">{isCaptain ? 'Capitão' : 'Membro'}</span>
          </span>
          <button
            onClick={logout}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-orange-400"
          >
            <LogOut size={16} /> Sair
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-9">
        <Outlet />
      </main>
    </div>
  );
}
