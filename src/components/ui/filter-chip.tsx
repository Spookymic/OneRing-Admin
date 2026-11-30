"use client";

interface FilterChipProps<T extends string> {
  id: T;
  current: T;
  onSelect: (id: T) => void;
  label: string;
  count?: number;
}

/** Pastille de filtre sélectionnable, avec un compteur facultatif. */
export function FilterChip<T extends string>({ id, current, onSelect, label, count }: FilterChipProps<T>) {
  const active = current === id;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(id)}
      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        active ? "border-primary bg-primary/10 text-primary" : "hover:bg-foreground/5 text-foreground/70"
      }`}
    >
      {label}{count != null ? ` (${count})` : ""}
    </button>
  );
}
