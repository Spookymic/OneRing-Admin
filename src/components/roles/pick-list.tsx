"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

export interface PickItem {
  id: string;
  label: string;
  detail?: string | null;
  badge?: string | null;
}

interface Props {
  items: PickItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  placeholder: string;
  empty: string;
  /** Nombre maximal d'éléments affichés (la recherche affine). */
  limit?: number;
}

/** Liste filtrable à sélection unique (rôle, utilisateur). */
export function PickList({ items, selectedId, onSelect, placeholder, empty, limit = 12 }: Props) {
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const filtered = items
    .filter((i) => !q || i.label.toLowerCase().includes(q) || (i.detail ?? "").toLowerCase().includes(q))
    .slice(0, limit);

  return (
    <div className="space-y-2 min-w-0">
      <Input placeholder={placeholder} value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="max-h-52 overflow-y-auto space-y-1 border rounded-md p-2 min-w-0">
        {filtered.map((i) => (
          <button
            type="button"
            key={i.id}
            aria-pressed={selectedId === i.id}
            className={`block w-full text-left px-3 py-2 rounded text-sm transition-colors min-w-0 ${
              selectedId === i.id ? "bg-primary/10 text-primary" : "hover:bg-foreground/5"
            }`}
            onClick={() => onSelect(i.id)}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-medium truncate">{i.label}</span>
              {i.badge && (
                <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-800 dark:bg-red-950 dark:text-red-300">
                  {i.badge}
                </span>
              )}
            </div>
            {i.detail && <div className="text-xs text-foreground/50 truncate">{i.detail}</div>}
          </button>
        ))}
        {filtered.length === 0 && <p className="text-sm text-foreground/50 px-3 py-2">{empty}</p>}
      </div>
    </div>
  );
}
