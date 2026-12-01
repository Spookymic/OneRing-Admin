"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { elevationsQuery } from "@/hooks/use-elevations";
import { createLocalStore } from "@/lib/local-store";
import { pendingRequests, unseenPending } from "@/lib/elevations";

const EMPTY: ReadonlySet<string> = new Set();

/** Demandes déjà signalées (par navigateur), pour ne notifier que les nouvelles. */
const seenStore = createLocalStore<ReadonlySet<string>>(
  "onering-seen-elevations",
  (raw) => {
    if (!raw) return EMPTY;
    try {
      return new Set(JSON.parse(raw) as string[]);
    } catch {
      return EMPTY;
    }
  },
  EMPTY
);

/**
 * Surveillance des demandes d'élévation Intune EPM : toast à l'arrivée d'une nouvelle demande en
 * attente (vérification toutes les minutes, sur tous les écrans). Le badge du menu affiche le total.
 */
export function ElevationWatcher() {
  const { data } = useQuery(elevationsQuery);
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!data?.supported) return;
    const seen = seenStore.getSnapshot();
    const fresh = unseenPending(data.items, seen);
    if (fresh.length > 0 && !pathname.startsWith("/dashboard/elevations")) {
      const first = fresh[0];
      toast({
        title: fresh.length === 1 ? "Nouvelle demande d'élévation" : `${fresh.length} nouvelles demandes d'élévation`,
        description:
          fresh.length === 1
            ? `${first.requestedByUserPrincipalName ?? "Utilisateur"} — ${first.applicationDetail?.fileName ?? "application"} sur ${first.deviceName ?? "?"}`
            : "En attente de validation dans Intune EPM.",
        action: { label: "Voir", onClick: () => router.push("/dashboard/elevations") },
      });
    }
    // On ne garde que les demandes encore en attente : la liste reste courte.
    const pendingIds = pendingRequests(data.items).map((r) => r.id);
    const next = JSON.stringify(pendingIds);
    if (fresh.length > 0 || pendingIds.length !== seen.size) seenStore.write(pendingIds.length > 0 ? next : null);
  }, [data, pathname, router, toast]);

  return null;
}
