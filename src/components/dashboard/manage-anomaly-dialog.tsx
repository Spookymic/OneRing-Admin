"use client";

import { EyeOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { M365User } from "@/services/graph/users";
import type { Anomaly, OrphanInfo, OwnedGroup } from "./use-dashboard-data";

/**
 * Boîte de dialogue « Gérer anomalie » : comptes à traiter (ouverture de la fiche, marquage
 * comme normal) et comptes marqués comme normaux (réaffichage).
 */
export function ManageAnomalyDialog({
  anomaly,
  dismissed,
  orphanGroupMap,
  onClose,
  onOpenUser,
  onOpenGroup,
  onDismissUser,
  onRestoreUser,
}: {
  anomaly: Anomaly | undefined;
  dismissed: ReadonlySet<string>;
  orphanGroupMap: Map<string, OrphanInfo>;
  onClose: () => void;
  /** Ouvre la fiche utilisateur sur l'onglet adapté à l'anomalie (la boîte est fermée avant). */
  onOpenUser: (user: M365User, tab: "groups" | "licenses") => void;
  onOpenGroup: (group: OwnedGroup) => void;
  onDismissUser: (anomalyId: string, userId: string) => void;
  onRestoreUser: (anomalyId: string, userId: string) => void;
}) {
  if (!anomaly) return null;
  const active = anomaly.users.filter((u) => !dismissed.has(`${anomaly.id}:${u.id}`) && !dismissed.has(anomaly.id));
  const normal = anomaly.users.filter((u) => dismissed.has(`${anomaly.id}:${u.id}`));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-card rounded-xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col mx-4">
        <div className="flex items-start justify-between p-5 border-b">
          <div>
            <h3 className="font-semibold text-sm">{anomaly.label}</h3>
            <p className="text-xs text-foreground/50 mt-0.5">{anomaly.hint}</p>
          </div>
          <button
            onClick={onClose}
            className="text-foreground/40 hover:text-foreground ml-4 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-5 space-y-4">
          {active.length > 0 && (
            <div>
              <p className="text-xs font-medium text-foreground/50 mb-2 uppercase tracking-wide">
                À traiter ({active.length})
              </p>
              <div className="space-y-1">
                {active.map((u) => {
                  const owned =
                    anomaly.id === "disabled-owns-group"
                      ? orphanGroupMap.get(u.id)?.ownedGroups ?? []
                      : [];
                  return (
                    <div key={u.id} className="rounded-md border px-3 py-2">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          className="min-w-0 text-left hover:text-primary transition-colors flex-1"
                          onClick={() => onOpenUser(u, anomaly.id.includes("group") ? "groups" : "licenses")}
                          title="Ouvrir la fiche utilisateur"
                        >
                          <p className="text-sm font-medium truncate">{u.displayName}</p>
                          <p className="text-xs text-foreground/40 truncate">{u.userPrincipalName}</p>
                        </button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-xs h-7 ml-2 shrink-0 text-foreground/50 hover:text-primary"
                          onClick={() => onDismissUser(anomaly.id, u.id)}
                        >
                          <EyeOff className="h-3 w-3 mr-1" />
                          Normal
                        </Button>
                      </div>
                      {owned.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className="text-xs text-foreground/40">Propriétaire de :</span>
                          {owned.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => onOpenGroup(g)}
                              className="text-xs rounded-full border px-2 py-0.5 hover:border-primary hover:text-primary transition-colors"
                              title="Ouvrir le groupe (propriétaires)"
                            >
                              {g.displayName}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {normal.length > 0 && (
            <div>
              <p className="text-xs font-medium text-foreground/50 mb-2 uppercase tracking-wide">
                Marqués comme normaux ({normal.length})
              </p>
              <div className="space-y-1">
                {normal.map((u) => (
                  <div key={u.id} className="flex items-center justify-between rounded-md border border-dashed px-3 py-2 opacity-60">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{u.displayName}</p>
                      <p className="text-xs text-foreground/40 truncate">{u.userPrincipalName}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs h-7 ml-2 shrink-0"
                      onClick={() => onRestoreUser(anomaly.id, u.id)}
                    >
                      Réafficher
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="p-5 border-t flex justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </div>
    </div>
  );
}
