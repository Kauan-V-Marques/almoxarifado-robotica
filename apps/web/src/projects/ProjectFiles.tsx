import { FILE_EXTENSIONS, fileNameSchema, MAX_FILE_BYTES, type Project, type ProjectFile } from '@almox/shared';
import { Download, FileBox, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';

import { getBlob } from '../api/client';
import { messageOf } from '../api/errors';
import { useRemoveFile, useStorage, useUploadFile } from '../api/queries';
import { useAuth } from '../auth/AuthContext';
import { Button, Card, ErrorMessage, formatDate, Modal } from '../components/ui';
import { formatSize, saveBlob } from './photo';

/** Motivo para nem enviar: o servidor confere de novo */
export function refusal(file: File): string | null {
  const name = fileNameSchema.safeParse(file.name);
  if (!name.success) return `${file.name}: ${name.error.issues[0]!.message}`;
  if (file.size > MAX_FILE_BYTES) return `${file.name} tem ${formatSize(file.size)}; o limite é ${formatSize(MAX_FILE_BYTES)}.`;
  return null;
}

export const ACCEPT = FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',');

export function ProjectFiles({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const { can } = useAuth();
  const upload = useUploadFile();
  const remove = useRemoveFile(project.id);
  const { data: storage } = useStorage();
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<ProjectFile | null>(null);

  async function send(files: File[]) {
    const refused = files.map(refusal).filter((reason) => reason !== null);
    setError(refused.length > 0 ? refused.join('\n') : null);
    for (const file of files) {
      if (refusal(file)) continue;
      setProgress(file.name);
      try {
        await upload.mutateAsync({ id: project.id, file, name: file.name, kind: 'file' });
      } catch (failure) {
        setError(`${file.name}: ${messageOf(failure)}`);
        break;
      }
    }
    setProgress(null);
  }

  async function download(file: ProjectFile) {
    setError(null);
    setDownloading(file.id);
    try {
      saveBlob(await getBlob(`/api/projects/${project.id}/files/${file.id}/download`), file.name);
    } catch (failure) {
      setError(messageOf(failure));
    }
    setDownloading(null);
  }

  return (
    <Card title="Arquivos do projeto">
      <div className="flex flex-col gap-3 p-4 text-sm">
        {canEdit && (
          <label
            className={`flex flex-col items-center gap-1 rounded-lg border border-dashed border-zinc-400 p-4 text-center focus-within:outline-2 focus-within:outline-orange-500 ${
              progress ? 'opacity-60' : 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              if (!progress) void send([...event.dataTransfer.files]);
            }}
          >
            <span className="flex items-center gap-2 font-semibold">
              <Upload size={16} /> {progress ? `Enviando ${progress}...` : 'Enviar arquivos'}
            </span>
            <span className="text-xs text-zinc-500">
              Fusion, SolidWorks, STEP, STL, PDF, ZIP... até {formatSize(MAX_FILE_BYTES)} cada. O STL aparece em 3D.
            </span>
            <input
              type="file"
              multiple
              accept={ACCEPT}
              disabled={progress !== null}
              className="sr-only"
              aria-label="Enviar arquivos"
              onChange={(event) => {
                void send([...(event.target.files ?? [])]);
                event.target.value = '';
              }}
            />
          </label>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {project.files.length === 0 && <p className="text-zinc-500">Nenhum arquivo guardado.</p>}
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {project.files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 py-2.5">
              <FileBox size={20} className="shrink-0 text-zinc-400" />
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{file.name}</p>
                <p className="text-xs text-zinc-500">
                  {formatSize(file.size)}, {formatDate(file.createdAt)}
                  {file.uploadedBy && `, por ${file.uploadedBy}`}
                </p>
              </div>
              {can('downloadFiles') && (
                <Button
                  variant="secondary"
                  aria-label={`Baixar ${file.name}`}
                  disabled={downloading !== null}
                  onClick={() => void download(file)}
                >
                  <Download size={16} /> {downloading === file.id ? 'Baixando...' : 'Baixar'}
                </Button>
              )}
              {canEdit && (
                <Button variant="ghost" className="px-2" aria-label={`Apagar ${file.name}`} onClick={() => setDeleting(file)}>
                  <Trash2 size={16} />
                </Button>
              )}
            </li>
          ))}
        </ul>
        {!can('downloadFiles') && project.files.length > 0 && (
          <p className="text-xs text-zinc-500">Para baixar os arquivos, peça a permissão a um capitão.</p>
        )}
        {canEdit && storage && (
          <p className="text-xs text-zinc-500">
            Espaço usado por todos os projetos: {formatSize(storage.usedBytes)} de {formatSize(storage.limitBytes)}.
          </p>
        )}
      </div>
      {deleting && (
        <Modal title="Apagar arquivo" onClose={() => setDeleting(null)}>
          <div className="flex flex-col gap-4 text-sm">
            <p>
              <strong>{deleting.name}</strong> será apagado para todos, e isso não pode ser desfeito.
            </p>
            {remove.error && <ErrorMessage>{messageOf(remove.error)}</ErrorMessage>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleting(null)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
              >
                Apagar arquivo
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
