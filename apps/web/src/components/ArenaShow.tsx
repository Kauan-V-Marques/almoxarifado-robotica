import { useEffect, useState } from 'react';

import { ARENAS } from '../scenes';

const EACH_MS = 12_000;

/** Troca de arena sozinho, até a pessoa escolher uma. Quem pediu menos movimento só troca clicando. */
export function ArenaShow() {
  const [index, setIndex] = useState(0);
  const [auto, setAuto] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const { name, Scene } = ARENAS[index]!;

  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(() => setIndex((current) => (current + 1) % ARENAS.length), EACH_MS);
    return () => clearInterval(timer);
  }, [auto]);

  return (
    <div className="hidden min-h-0 flex-1 flex-col items-center justify-center gap-6 px-10 pb-10 lg:flex">
      <div key={name} className="scene-in flex min-h-0 w-full flex-1 items-center justify-center">
        <Scene className="h-full max-h-[58vh] w-full max-w-lg" />
      </div>
      <div role="group" aria-label="Arena" className="flex flex-wrap justify-center gap-2">
        {ARENAS.map((arena, i) => (
          <button
            key={arena.name}
            type="button"
            aria-pressed={i === index}
            onClick={() => {
              setIndex(i);
              setAuto(false);
            }}
            className={`relative overflow-hidden rounded-lg px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-orange-400 ${
              i === index ? 'bg-mat-light font-semibold text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
            }`}
          >
            {arena.name}
            {auto && i === index && (
              <span
                aria-hidden="true"
                className="arena-timer absolute inset-x-0 bottom-0 h-0.5 bg-orange-400"
                style={{ animationDuration: `${EACH_MS}ms` }}
              />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
