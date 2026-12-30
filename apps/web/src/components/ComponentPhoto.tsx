import type { ComponentItem } from '@almox/shared';
import { Package } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { usePhoto } from '../api/queries';
import { BlobImage } from './BlobImage';

/** Uma lista grande só baixa as fotos que aparecem na tela */
function useSeen() {
  const element = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !element.current) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), { rootMargin: '200px' });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [seen]);
  return { element, seen };
}

type Item = Pick<ComponentItem, 'id' | 'name' | 'photoId'>;

export function ComponentPhoto({ item, className = 'size-12' }: { item: Item; className?: string }) {
  const { element, seen } = useSeen();
  const { data } = usePhoto(item.id, item.photoId, seen);
  return (
    <span
      ref={element}
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500 ${className}`}
    >
      {data && item.photoId !== null ? (
        <BlobImage blob={data} alt={`Foto de ${item.name}`} className="size-full object-cover" />
      ) : (
        <Package size={20} strokeWidth={1.5} aria-hidden="true" />
      )}
    </span>
  );
}

/** A foto inteira, sem cortar */
export function FullPhoto({ item }: { item: Item }) {
  const { data } = usePhoto(item.id, item.photoId);
  return data ? <BlobImage blob={data} alt={`Foto de ${item.name}`} className="max-h-[70vh] w-full rounded-lg object-contain" /> : null;
}
