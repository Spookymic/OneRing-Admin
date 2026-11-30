"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { skusQuery, usersQuery } from "@/hooks/use-directory";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api";
import { getSkuFriendlyName } from "@/lib/license-names";
import type { TabProps } from "./shared";

export function LicensesTab({ user, open, active }: TabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ── Licences ─────────────────────────────────────────────────────
  const { data: skus, isLoading: skusLoading } = useQuery({
    ...skusQuery,
    enabled: open && active,
  });

  const licenseMutation = useMutation({
    mutationFn: ({
      skuId, skuName, action,
    }: { skuId: string; skuName: string; action: "assign" | "remove" }) =>
      apiFetch(`/api/licenses/${user.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skuId, skuName, action }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: usersQuery.queryKey });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      toast({ title: "Licence mise à jour" });
    },
    onError: (err: Error) =>
      toast({ title: "Erreur", description: err.message, variant: "destructive" }),
  });

  if (!active) return null;

  const userSkuIds = new Set(user.assignedLicenses.map((l) => l.skuId));

  return (
    <div>
      <h3 className="font-medium text-sm flex items-center gap-2 mb-4">
        <Shield className="h-4 w-4" />
        Licences assignées
      </h3>
      {skusLoading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : skus && skus.length > 0 ? (
        <div className="space-y-2">
          {skus.map((sku) => {
            const assigned = userSkuIds.has(sku.skuId);
            const name = getSkuFriendlyName(sku.skuPartNumber);
            const total = sku.prepaidUnits.enabled;
            const isFull = sku.consumedUnits >= total && total > 0 && !assigned;
            return (
              <div
                key={sku.skuId}
                className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${assigned ? "border-primary/30 bg-primary/5" : "border-border"}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{name}</p>
                  <p className="text-xs text-foreground/40 mt-0.5">
                    {sku.consumedUnits}/{total} utilisées
                    {isFull && <span className="text-red-500 ml-2">— Complet</span>}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={assigned ? "destructive" : "outline"}
                  className="ml-3 shrink-0 h-7 text-xs"
                  onClick={() => licenseMutation.mutate({ skuId: sku.skuId, skuName: name, action: assigned ? "remove" : "assign" })}
                  disabled={licenseMutation.isPending || (isFull && !assigned)}
                >
                  {assigned ? "Retirer" : isFull ? "Complet" : "Assigner"}
                </Button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-foreground/40 text-center py-4">Aucun abonnement disponible</p>
      )}
    </div>
  );
}
