"use client";

import Link from "next/link";
import { Shield } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { M365User } from "@/services/graph/users";
import type { SubscribedSku } from "@/services/graph/licenses";
import { getSkuFriendlyName } from "@/lib/license-names";
import { ExportBtn } from "./dashboard-frame";

/** Cadre « Abonnements Microsoft 365 » : une carte cliquable par SKU (vers l'écran Licences). */
export function SkuGrid({
  skus,
  skusLoading,
  users,
  onExport,
}: {
  skus: SubscribedSku[] | undefined;
  skusLoading: boolean;
  /** Annuaire : compte des assignations réelles (à défaut, unités consommées du SKU). */
  users: M365User[] | undefined;
  onExport: () => void;
}) {
  if (!((skus && skus.length > 0) || skusLoading)) return null;
  return (
    <div>
      <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
        <Shield className="h-4 w-4 text-primary" />
        Abonnements Microsoft 365
        <span className="text-foreground/40 font-normal">(cliquer pour voir les utilisateurs)</span>
        <ExportBtn onClick={onExport} />
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {skusLoading
          ? Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-4">
                <Skeleton className="h-16 w-full" />
              </Card>
            ))
          : skus?.map((sku) => {
              const assignedCount =
                users?.filter((u) =>
                  u.assignedLicenses.some((l) => l.skuId === sku.skuId)
                ).length ?? sku.consumedUnits;
              const total = sku.prepaidUnits.enabled;
              const pct = total > 0 ? Math.round((assignedCount / total) * 100) : 0;
              const isFull = assignedCount >= total && total > 0;

              return (
                <Link key={sku.skuId} href={`/dashboard/licenses?sku=${sku.skuId}`}>
                  <Card className="p-4 space-y-2 hover:border-primary hover:shadow-sm transition-all cursor-pointer">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium leading-tight">
                        {getSkuFriendlyName(sku.skuPartNumber)}
                      </p>
                      {isFull && (
                        <Badge variant="destructive" className="text-xs shrink-0">
                          Complet
                        </Badge>
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-foreground/50">
                        <span>{assignedCount} assigné{assignedCount !== 1 ? "s" : ""}</span>
                        <span>{total} dispo.</span>
                      </div>
                      <div className="h-1.5 bg-foreground/8 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${isFull ? "bg-destructive" : "bg-primary"}`}
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
      </div>
    </div>
  );
}
