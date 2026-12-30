import type { Project } from '@almox/shared';
import { useEffect, useRef } from 'react';

import { useFileView } from '../api/queries';
import { Robot } from '../components/Robot';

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
    <div className={`flex items-center justify-center bg-mat ${className}`}>
      <Robot size={64} />
    </div>
  );
}
