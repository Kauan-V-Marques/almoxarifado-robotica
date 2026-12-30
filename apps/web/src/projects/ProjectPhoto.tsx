import type { Project } from '@almox/shared';
import { Bot } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { useFileView } from '../api/queries';

export function ProjectPhoto({ project, className = '' }: { project: Project; className?: string }) {
  const { data } = useFileView(project.id, project.imageId);
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!data || !image.current) return;
    const url = URL.createObjectURL(data);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [data]);

  if (project.imageId !== null && data) return <img ref={image} alt={`Foto de ${project.name}`} className={`object-cover ${className}`} />;
  return (
    <div className={`flex items-center justify-center bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-600 ${className}`}>
      <Bot size={40} strokeWidth={1.5} />
    </div>
  );
}
