import { isStl, type Project } from '@almox/shared';
import { lazy, Suspense, useState } from 'react';

import { messageOf } from '../api/errors';
import { useFileView, useUploadFile } from '../api/queries';
import { showToast } from '../components/toast';
import { Card, ErrorMessage, Loading } from '../components/ui';

const StlViewer = lazy(() => import('./StlViewer'));

/** O STL mais novo do projeto em 3D; com mais de um, a pessoa escolhe. */
export function ModelPanel({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const upload = useUploadFile();
  const models = project.files.filter((file) => isStl(file.name));
  const [chosen, setChosen] = useState<number | null>(null);
  const model = models.find((file) => file.id === chosen) ?? models[0];
  const { data, error } = useFileView(project.id, model?.id ?? null);

  const savePhoto = (photo: Blob) =>
    upload.mutate({ id: project.id, file: photo, name: 'foto.jpg', kind: 'image' }, { onSuccess: () => showToast('Foto do projeto trocada') });

  return (
    <Card
      title="Modelo 3D"
      action={
        models.length > 1 && (
          <select
            aria-label="Modelo mostrado"
            className="max-w-52 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            value={model?.id}
            onChange={(event) => setChosen(Number(event.target.value))}
          >
            {models.map((file) => (
              <option key={file.id} value={file.id}>
                {file.name}
              </option>
            ))}
          </select>
        )
      }
    >
      <div className="h-96">
        {!model && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-zinc-500">
            <p className="font-medium text-zinc-700 dark:text-zinc-300">Envie um arquivo STL para ver o projeto em 3D</p>
            <p>No Fusion: botão direito no corpo, "Salvar como malha", STL.</p>
            <p>No SolidWorks: Salvar como, tipo STL.</p>
          </div>
        )}
        {upload.error && <ErrorMessage>{messageOf(upload.error)}</ErrorMessage>}
        {error && <ErrorMessage>{messageOf(error)}</ErrorMessage>}
        {model && !data && !error && <Loading />}
        {model && data && (
          <Suspense fallback={<Loading />}>
            <StlViewer key={model.id} file={data} name={model.name} onPhoto={canEdit ? savePhoto : undefined} />
          </Suspense>
        )}
      </div>
    </Card>
  );
}
