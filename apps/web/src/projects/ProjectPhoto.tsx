import type { Project } from '@almox/shared';

import { useFileView } from '../api/queries';
import { BlobImage } from '../components/BlobImage';
import { Robot } from '../components/Robot';

export function ProjectPhoto({ project, className = '' }: { project: Project; className?: string }) {
  const { data } = useFileView(project.id, project.imageId);
  if (project.imageId !== null && data) {
    return <BlobImage blob={data} alt={`Foto de ${project.name}`} className={`object-cover ${className}`} />;
  }
  return (
    <div className={`flex items-center justify-center bg-mat ${className}`}>
      <Robot size={64} />
    </div>
  );
}
