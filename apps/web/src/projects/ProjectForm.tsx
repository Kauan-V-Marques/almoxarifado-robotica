import { isStl, type Project, type ProjectInput, projectSchema } from '@almox/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { messageOf } from '../api/errors';
import { useSaveProject, useUploadFile } from '../api/queries';
import { Button, ErrorMessage, Field, Modal } from '../components/ui';
import { shrinkPhoto } from './photo';
import { ACCEPT, refusal } from './ProjectFiles';

function PhotoPreview({ photo }: { photo: Blob }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  return <img ref={image} alt="Foto escolhida" className="h-40 w-full object-cover" />;
}

/** Cadastra ou edita. Grava o projeto primeiro e depois envia a foto e os arquivos. */
export function ProjectForm({ project, onClose, onSaved }: { project?: Project; onClose: () => void; onSaved: (id: number) => void }) {
  const save = useSaveProject();
  const upload = useUploadFile();
  const descriptionId = useId();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Já criado, mas um arquivo falhou: tentar de novo não pode criar outro
  const [savedId, setSavedId] = useState(project?.id);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProjectInput, unknown, z.output<typeof projectSchema>>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: project?.name ?? '',
      description: project?.description ?? '',
      weightLimitG: project?.weightLimitG == null ? '' : String(project.weightLimitG).replace('.', ','),
    },
  });

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPhoto(await shrinkPhoto(file));
      setError(null);
    } catch {
      setError('Não consegui abrir esta foto. Use JPG, PNG ou WebP.');
    }
  };
  const chooseFiles = (chosen: File[]) => {
    const refused = chosen.map(refusal).filter((reason) => reason !== null);
    setError(refused.length > 0 ? refused.join('\n') : null);
    setFiles(chosen.filter((file) => !refusal(file)));
  };

  const onSubmit = handleSubmit(async (data) => {
    setError(null);
    setProgress('Salvando...');
    try {
      const { id } = await save.mutateAsync({ id: savedId, data });
      setSavedId(id);
      const model = files.find((file) => isStl(file.name));
      const cover =
        photo ?? (model && !project ? await import('./stage').then(({ photoOfStl }) => photoOfStl(model)).catch(() => null) : null);
      if (cover) {
        setProgress('Enviando a foto...');
        await upload.mutateAsync({ id, file: cover, name: 'foto.jpg', kind: 'image' });
        setPhoto(null);
      }
      for (const file of files) {
        setProgress(`Enviando ${file.name}...`);
        await upload.mutateAsync({ id, file, name: file.name, kind: 'file' });
        setFiles((current) => current.filter((other) => other !== file));
      }
      onSaved(id);
    } catch (failure) {
      setError(messageOf(failure));
      setProgress(null);
    }
  });

  const picker =
    'flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed border-zinc-400 text-sm font-semibold focus-within:outline-2 focus-within:outline-orange-500 hover:bg-zinc-50 dark:hover:bg-zinc-800';

  return (
    <Modal title={project ? `Editar ${project.name}` : 'Novo projeto'} onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
        <label className={`${picker} ${photo ? '' : 'h-24'}`}>
          {photo ? (
            <PhotoPreview photo={photo} />
          ) : (
            <>
              <ImagePlus size={18} /> {project?.imageId != null ? 'Trocar a foto' : 'Foto do projeto'}
            </>
          )}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Foto do projeto"
            onChange={(event) => void choosePhoto(event.target.files?.[0])}
          />
        </label>
        <Field label="Nome" placeholder="ex.: Trovão" error={errors.name?.message} {...register('name')} />
        <div className="flex flex-col gap-1">
          <label htmlFor={descriptionId} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Sobre o projeto (opcional)
          </label>
          <textarea
            id={descriptionId}
            rows={3}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/40 dark:border-zinc-700 dark:bg-zinc-900"
            {...register('description')}
          />
          {errors.description && <p className="text-xs text-red-600 dark:text-red-400">{errors.description.message}</p>}
        </div>
        <Field
          label="Limite de peso da categoria (opcional)"
          placeholder="ex.: 500 g ou 3 kg"
          error={errors.weightLimitG?.message}
          {...register('weightLimitG')}
        />
        {!project && (
          <label className={`${picker} flex-col p-3`}>
            <span className="flex items-center gap-2">
              <Upload size={16} /> {files.length > 0 ? files.map((file) => file.name).join(', ') : 'Arquivos do Fusion, SolidWorks ou STL'}
            </span>
            <span className="text-xs font-normal text-zinc-500">Opcional. Com um STL e sem foto, a capa sai do 3D.</span>
            <input
              type="file"
              multiple
              accept={ACCEPT}
              className="sr-only"
              aria-label="Arquivos do projeto"
              onChange={(event) => chooseFiles([...(event.target.files ?? [])])}
            />
          </label>
        )}
        {error && <ErrorMessage>{savedId && !project ? `O projeto foi criado, mas faltou uma parte. ${error}` : error}</ErrorMessage>}
        <Button type="submit" disabled={progress !== null}>
          {progress ?? (project ? 'Salvar' : 'Criar projeto')}
        </Button>
      </form>
    </Modal>
  );
}
