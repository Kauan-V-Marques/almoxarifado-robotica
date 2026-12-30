import type { Shortage } from '@almox/shared';
import { TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';

/** Que peça falta, quantas e para qual projeto */
export function ShortageNotice({ shortages }: { shortages: Shortage[] }) {
  if (shortages.length === 0) return null;
  return (
    <section
      aria-label="Peças que faltam para os projetos"
      className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
    >
      <TriangleAlert size={20} className="mt-0.5 shrink-0" />
      <div>
        <h2 className="font-semibold">O estoque não dá para todos os projetos</h2>
        <ul className="mt-1 flex flex-col gap-1">
          {shortages.map((shortage) => (
            <li key={shortage.componentId}>
              {shortage.missing === 1 ? 'Falta 1' : `Faltam ${shortage.missing}`} {shortage.name} para{' '}
              {shortage.projects.map((project, index) => (
                <span key={project.id}>
                  {index > 0 && ', '}
                  <Link to={`/projetos/${project.id}`} className="font-semibold underline underline-offset-2">
                    {project.name}
                  </Link>
                  {shortage.projects.length > 1 && ` (${project.missing})`}
                </span>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
