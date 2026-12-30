import { Camera, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, ErrorMessage } from '../components/ui';
import { createStage, type Stage } from './stage';

const size = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 0 });

/** O three.js só é baixado quando há um modelo para mostrar (este arquivo é carregado sob demanda). */
interface StlViewerProps {
  file: Blob;
  name: string;
  /** Usa a vista atual como foto do projeto; sem isto o botão não aparece */
  onPhoto?: (photo: Blob) => void;
}

export default function StlViewer({ file, name, onPhoto }: StlViewerProps) {
  const container = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [state, setState] = useState<{ dimensions?: Stage['dimensions']; error?: string }>({});

  useEffect(() => {
    let cancelled = false;
    void file
      .arrayBuffer()
      .then((data) => {
        if (cancelled || !container.current) return;
        stage.current = createStage(container.current, data);
        setState({ dimensions: stage.current.dimensions });
      })
      .catch(() => {
        if (!cancelled) setState({ error: 'Não consegui abrir este 3D. Confira se é um STL válido e se o navegador permite WebGL.' });
      });
    return () => {
      cancelled = true;
      stage.current?.dispose();
      stage.current = null;
    };
  }, [file]);

  if (state.error) return <ErrorMessage>{state.error}</ErrorMessage>;
  return (
    <div className="relative h-full min-h-80">
      <div ref={container} role="img" aria-label={`Modelo 3D: ${name}`} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
        <span>
          {state.dimensions &&
            `${size(state.dimensions.x)} x ${size(state.dimensions.y)} x ${size(state.dimensions.z)} mm`}
        </span>
        <span className="pointer-events-auto flex shrink-0 gap-2">
          {onPhoto && state.dimensions && (
            <Button variant="secondary" className="px-2.5" onClick={() => void stage.current?.photo().then(onPhoto)}>
              <Camera size={14} /> Usar como foto
            </Button>
          )}
          <Button variant="secondary" className="px-2.5" aria-label="Centralizar" title="Centralizar" onClick={() => stage.current?.reset()}>
            <RotateCcw size={14} />
          </Button>
        </span>
      </div>
    </div>
  );
}
