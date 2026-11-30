import { TableCell, TableRow } from "@/components/ui/table";
import { Loader } from "@/components/ui/loader";

/** Ligne de tableau « aucun résultat ». */
export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="text-center text-foreground/40 py-8">{children}</TableCell>
    </TableRow>
  );
}

/** Ligne de tableau de chargement. */
export function LoadingRow({ colSpan, label }: { colSpan: number; label: string }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan}>
        <div className="py-10"><Loader label={label} /></div>
      </TableCell>
    </TableRow>
  );
}
