"use client";

import { TableHead } from "@/components/ui/table";
import { ChevronsUpDown, ChevronUp, ChevronDown } from "lucide-react";
import type { SortDir } from "@/lib/use-sort";

interface SortableHeadProps<C extends string> {
  label: string;
  col: C;
  activeCol: C | null;
  dir: SortDir;
  onToggle: (col: C) => void;
  className?: string;
}

export function SortableHead<C extends string>({ label, col, activeCol, dir, onToggle, className }: SortableHeadProps<C>) {
  const isActive = activeCol === col;
  const Icon = isActive ? (dir === "asc" ? ChevronUp : ChevronDown) : ChevronsUpDown;

  return (
    <TableHead
      className={`cursor-pointer select-none whitespace-nowrap ${className ?? ""}`}
      onClick={() => onToggle(col)}
    >
      <span className={`inline-flex items-center gap-1 hover:text-primary transition-colors ${isActive ? "text-primary" : ""}`}>
        {label}
        <Icon className="h-3.5 w-3.5 shrink-0" />
      </span>
    </TableHead>
  );
}
