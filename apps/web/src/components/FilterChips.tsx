interface FilterChipsProps<T> {
  label: string;
  options: { value: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Fileira de botões em que só um fica escolhido. */
export function FilterChips<T extends string | number | null>({ label, options, value, onChange }: FilterChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value ?? 'todos'}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            option.value === value
              ? 'bg-orange-600 text-white'
              : 'bg-white text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300'
          }`}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}
