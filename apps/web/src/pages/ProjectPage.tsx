import { shortagesOf } from '@almox/shared';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { messageOf } from '../api/errors';
import { useDeleteProject, useProject } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { showToast } from '../components/toast';
import { Button, ErrorMessage, formatDate, Loading, Modal } from '../components/ui';
import { ModelPanel } from '../projects/ModelPanel';
import { ProjectCharts } from '../projects/ProjectCharts';
import { ProjectFiles } from '../projects/ProjectFiles';
import { ProjectForm } from '../projects/ProjectForm';
import { ProjectItems } from '../projects/ProjectItems';
import { ProjectPhoto } from '../projects/ProjectPhoto';
import { ShortageNotice } from '../projects/ShortageNotice';

export function ProjectPage() {
  const id = Number(useParams().id);
  const { user, can } = useAuth();
  const navigate = useNavigate();
  const { data: project, error } = useProject(id);
  const remove = useDeleteProject();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const close = () => setDialog(null);
  const canEdit = can('editProjects');

  const back = (
    <Link to="/projetos" viewTransition className="inline-flex items-center gap-1 self-start text-sm font-medium text-zinc-600 hover:underline dark:text-zinc-400">
      <ArrowLeft size={16} /> Todos os projetos
    </Link>
  );
  if (error || !project) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        {error ? <ErrorMessage>{messageOf(error)}</ErrorMessage> : <Loading />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {back}
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="overflow-hidden rounded-xl sm:w-60" style={{ viewTransitionName: `projeto-${id}` }}>
          <ProjectPhoto project={project} className="aspect-4/3 w-full" />
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <h1 className="text-4xl font-bold break-words">{project.name}</h1>
          {project.description && (
            <p className="max-w-prose whitespace-pre-line text-zinc-600 dark:text-zinc-400">{project.description}</p>
          )}
          <p className="text-sm text-zinc-500">
            Criado em {formatDate(project.createdAt)}
            {project.createdBy && ` por ${project.createdBy}`}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            {canEdit && (
              <Button variant="secondary" onClick={() => setDialog('edit')}>
                <Pencil size={16} /> Editar projeto
              </Button>
            )}
            {user?.role === 'captain' && (
              <Button variant="ghost" onClick={() => setDialog('delete')}>
                <Trash2 size={16} /> Apagar
              </Button>
            )}
          </div>
        </div>
      </header>

      <ShortageNotice shortages={shortagesOf([project])} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ProjectCharts project={project} />
        <ModelPanel project={project} canEdit={canEdit} />
      </div>
      <ProjectItems project={project} canEdit={canEdit} />
      <ProjectFiles project={project} canEdit={canEdit} />

      {dialog === 'edit' && (
        <ProjectForm
          project={project}
          onClose={close}
          onSaved={() => {
            showToast('Projeto salvo');
            close();
          }}
        />
      )}
      {dialog === 'delete' && (
        <Modal title="Apagar projeto" onClose={close}>
          <div className="flex flex-col gap-4 text-sm">
            <p>
              <strong>{project.name}</strong> será apagado com a foto e {project.files.length} arquivo(s). As peças continuam no
              estoque. Isso não pode ser desfeito.
            </p>
            {remove.error && <ErrorMessage>{messageOf(remove.error)}</ErrorMessage>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={close}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate(project.id, { onSuccess: () => void navigate('/projetos') })}
              >
                Apagar projeto
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
