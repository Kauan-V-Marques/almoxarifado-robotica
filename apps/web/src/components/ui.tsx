import { X } from 'lucide-react';
import { type ButtonHTMLAttributes, type InputHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';

const cx = (...classes: (string | false | undefined)[]) => classes.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: 'bg-orange-600 text-white hover:bg-orange-700',
    secondary:
      'border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800',
  };
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition active:translate-y-px',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:opacity-50',
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export function Field({ label, error, id, ...props }: FieldProps) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-erro` : undefined}
        className={cx(
          'rounded-lg border bg-white px-3 py-2 text-sm text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100',
          'focus:ring-2 focus:ring-orange-500/40',
          error ? 'border-red-500' : 'border-zinc-300 focus:border-orange-500 dark:border-zinc-700',
        )}
        {...props}
      />
      {error && (
        <p id={`${inputId}-erro`} className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

export function Badge({ tone, children }: { tone: 'gray' | 'orange' | 'red' | 'green'; children: ReactNode }) {
  const tones = {
    gray: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    orange: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
    red: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
    green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  };
  return <span className={cx('inline-flex rounded-sm px-2 py-0.5 text-xs font-semibold', tones[tone])}>{children}</span>;
}

export function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="overflow-clip rounded-xl bg-white dark:bg-zinc-900">
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          {title && <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';

interface ModalProps {
  title: string;
  onClose: () => void;
  size?: 'md' | 'xl';
  children: ReactNode;
}

/** Fecha no X ou com Esc. Clicar fora não fecha: era fácil perder o que já estava digitado. */
export function Modal({ title, onClose, size = 'md', children }: ModalProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  // Guardado antes de abrir: é para lá que o foco volta
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    // No painel, e não no primeiro campo: no celular o teclado subiria e taparia a janela
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);

  /** Tab dá a volta dentro da janela, em vez de ir para a página que está atrás */
  const keepFocus = (event: ReactKeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const items = [...panel.current!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.tabIndex >= 0);
    const [first, last] = [items[0], items.at(-1)];
    const active = document.activeElement;
    if (event.shiftKey ? active === first || active === panel.current : active === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-zinc-950/60 p-4 backdrop-blur-[2px]">
      <div
        ref={panel}
        role="dialog"
        tabIndex={-1}
        onKeyDown={keepFocus}
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(
          'modal-panel my-auto w-full rounded-2xl bg-white p-5 shadow-2xl outline-none dark:bg-zinc-900',
          size === 'xl' ? 'max-w-6xl' : 'max-w-md',
        )}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id={titleId} className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {title}
          </h2>
          <Button variant="ghost" aria-label="Fechar" onClick={onClose} className="px-2">
            <X size={18} />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg whitespace-pre-line bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
      {children}
    </p>
  );
}

export function Loading() {
  return (
    <p className="flex items-center gap-3 p-6 text-sm text-zinc-500">
      <svg viewBox="0 0 64 20" className="h-5 w-16" aria-hidden="true">
        <path d="M4 10 H20 L28 3 H38 L46 10 H60" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.35" />
        <path d="M4 10 H20 L28 3 H38 L46 10 H60" pathLength={100} fill="none" stroke="#f0611f" strokeWidth="2.5" className="loading-pulse" />
        <circle cx="4" cy="10" r="3" fill="currentColor" />
        <circle cx="60" cy="10" r="3" fill="currentColor" />
      </svg>
      Carregando...
    </p>
  );
}

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
