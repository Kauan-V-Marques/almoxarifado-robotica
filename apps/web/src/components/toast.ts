import { useSyncExternalStore } from 'react';

const VISIBLE_MS = 3500;
/** Um erro leva mais tempo para ler */
const ERROR_MS = 8000;

/** borrow, return e renew são acertos com uma cena: o robô leva a peça, guarda a peça ou ganha mais pista */
type Tone = 'success' | 'error' | 'borrow' | 'return' | 'renew';

let current: { id: number; text: string; tone: Tone } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 0;
const listeners = new Set<() => void>();

function set(value: typeof current) {
  current = value;
  for (const listener of listeners) listener();
}

/** Aviso curto, que some sozinho e continua à vista mesmo se o item sair da lista. */
export function showToast(text: string, tone: Tone = 'success') {
  clearTimeout(timer);
  set({ id: nextId++, text, tone });
  timer = setTimeout(() => set(null), tone === 'error' ? ERROR_MS : VISIBLE_MS);
}

export function clearToast() {
  clearTimeout(timer);
  set(null);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useToast = () => useSyncExternalStore(subscribe, () => current);
