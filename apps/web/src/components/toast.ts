import { useSyncExternalStore } from 'react';

const VISIBLE_MS = 3500;

let current: { id: number; text: string } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 0;
const listeners = new Set<() => void>();

function set(value: typeof current) {
  current = value;
  for (const listener of listeners) listener();
}

/** Aviso curto de que deu certo: some sozinho. */
export function showToast(text: string) {
  clearTimeout(timer);
  set({ id: nextId++, text });
  timer = setTimeout(() => set(null), VISIBLE_MS);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useToast = () => useSyncExternalStore(subscribe, () => current);
