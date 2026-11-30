"use client";

import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AuditLogEntry } from "@/lib/audit-types";
import { ExportBtn } from "./dashboard-frame";
import { AUDIT_ACTION_LABELS } from "./dashboard-exports";

/** Cadre « Modifications récentes » : les 8 dernières entrées du journal d'audit. */
export function RecentAudit({
  auditLogs,
  loading,
  onExport,
}: {
  auditLogs: AuditLogEntry[] | undefined;
  loading: boolean;
  onExport: () => void;
}) {
  return (
    <div>
      <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
        <History className="h-4 w-4 text-primary" />
        Modifications récentes
        <ExportBtn onClick={onExport} />
      </h3>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Administrateur</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Cible</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 4 }).map((_, j) => (
                      <TableCell key={j}>
                        <Skeleton className="h-4 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : auditLogs?.slice(0, 8).map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-foreground/50 whitespace-nowrap">
                      {format(new Date(log.createdAt), "dd MMM HH:mm", { locale: fr })}
                    </TableCell>
                    <TableCell className="text-sm">{log.userUpn}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">
                        {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{log.targetName}</TableCell>
                  </TableRow>
                ))}
            {!loading && (!auditLogs || auditLogs.length === 0) && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-center text-foreground/40 py-6 text-sm"
                >
                  Aucune modification enregistrée
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
