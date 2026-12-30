import { ImagePlus } from 'lucide-react';
import { useState } from 'react';

import { shrinkPhoto } from '../projects/photo';
import { BlobImage } from './BlobImage';

interface PhotoFieldProps {
  label: string;
  /** Foto nova, ou a que já está guardada */
  photo: Blob | null;
  maxSide?: number;
  onChange: (photo: Blob) => void;
}

/** Escolhe uma foto; no celular, também dá para tirar na hora. Já sai reduzida. */
export function PhotoField({ label, photo, maxSide, onChange }: PhotoFieldProps) {
  const [error, setError] = useState<string | null>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange(await shrinkPhoto(file, maxSide));
      setError(null);
    } catch {
      setError('Não consegui abrir esta foto. Use JPG, PNG ou WebP.');
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <label className="relative flex h-40 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-zinc-400 text-sm font-semibold focus-within:outline-2 focus-within:outline-orange-500 hover:bg-zinc-50 dark:hover:bg-zinc-800">
        {photo && <BlobImage blob={photo} alt="Foto escolhida" className="size-full object-contain" />}
        <span className={`flex items-center gap-2 ${photo ? 'absolute bottom-2 rounded-md bg-zinc-950/75 px-2.5 py-1 text-white' : ''}`}>
          <ImagePlus size={18} /> {photo ? 'Trocar a foto' : label}
        </span>
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label={label}
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </label>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
