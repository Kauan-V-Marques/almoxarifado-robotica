import { formatWeight, normalizeName, shortagesOf, totalOf } from '@almox/shared';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { messageOf } from '../api/errors';
import { useProjects } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { Badge, Button, ErrorMessage, Loading } from '../components/ui';
import { ProjectForm } from '../projects/ProjectForm';
import { ProjectPhoto } from '../projects/ProjectPhoto';
import { ShortageNotice } from '../projects/ShortageNotice';

export function ProjectsPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const { data, error } = useProjects();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const shown = data?.filter((project) => normalizeName(project.name).includes(normalizeName(search)));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Projetos</h1>
        {can('editProjects') && (
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} /> Novo projeto
          </Button>
        )}
      </div>
      {error && <ErrorMessage>{messageOf(error)}</ErrorMessage>}
      {!data && !error && <Loading />}
      {data && <ShortageNotice shortages={shortagesOf(data)} />}
      {data && data.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="absolute top-2.5 left-3 text-zinc-400" size={16} />
          <input
            aria-label="Buscar projeto"
            placeholder="Buscar projeto"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
      )}
      {shown?.length === 0 && (
        <p className="py-10 text-center text-sm text-zinc-500">
          {data!.length > 0
            ? 'Nenhum projeto com esse nome.'
            : can('editProjects')
              ? 'Nenhum projeto ainda. Crie o primeiro com a foto do robô.'
              : 'Nenhum projeto ainda.'}
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown?.map((project) => {
          const missing = project.items.reduce((sum, item) => sum + item.missing, 0);
          const weight = totalOf(project.items, 'weightG').total;
          const over = project.weightLimitG !== null && weight > project.weightLimitG;
          return (
            <li key={project.id}>
              <Link
                to={`/projetos/${project.id}`}
                className="project-card group flex h-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="overflow-hidden">
                  <ProjectPhoto project={project} className="h-44 w-full transition duration-500 group-hover:scale-105" />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <h2 className="text-lg font-semibold">{project.name}</h2>
                  {project.description && <p className="line-clamp-2 text-sm text-zinc-500">{project.description}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 text-sm">
                    <span className="font-medium">{formatWeight(weight)}</span>
                    {project.weightLimitG !== null && <span className="text-zinc-500">de {formatWeight(project.weightLimitG)}</span>}
                    {over && <Badge tone="red">Acima do limite</Badge>}
                    {missing > 0 && <Badge tone="red">{missing === 1 ? 'Falta 1 peça' : `Faltam ${missing} peças`}</Badge>}
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {creating && <ProjectForm onClose={() => setCreating(false)} onSaved={(id) => void navigate(`/projetos/${id}`)} />}
    </div>
  );
}
