"use client";

import { useCallback } from "react";
import { createLocalStore } from "@/lib/local-store";

/**
 * Anomalies masquées (« marquées comme normales »), persistées dans le localStorage du navigateur.
 * Format des entrées : "anomalyId" (toute l'anomalie) ou "anomalyId:userId" (un compte / groupe précis).
 * Vide au rendu serveur (pas de décalage d'hydratation) ; un localStorage indisponible n'empêche pas
 * de masquer pendant la session (voir `createLocalStore`).
 */
const EMPTY: ReadonlySet<string> = new Set();

function parseDismissed(raw: string | null): ReadonlySet<string> {
  if (!raw) return EMPTY;
  try {
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return EMPTY;
  }
}

const dismissedStore = createLocalStore("onering-dismissed-anomalies", parseDismissed, EMPTY);

function edit(mutate: (s: Set<string>) => void) {
  const next = new Set(dismissedStore.getSnapshot());
  mutate(next);
  dismissedStore.write(next.size > 0 ? JSON.stringify([...next]) : null);
}

export interface DismissedAnomalies {
  dismissed: ReadonlySet<string>;
  /** Masque toute une anomalie. */
  dismissAnomaly: (anomalyId: string) => void;
  /** Marque un compte (ou un groupe) précis comme normal pour une anomalie. */
  dismissUser: (anomalyId: string, userId: string) => void;
  restoreUser: (anomalyId: string, userId: string) => void;
  /** Réaffiche tout ce qui a été masqué. */
  restoreAll: () => void;
}

export function useDismissedAnomalies(): DismissedAnomalies {
  const dismissed = dismissedStore.useValue();

  const dismissAnomaly = useCallback((anomalyId: string) => edit((s) => s.add(anomalyId)), []);
  const dismissUser = useCallback(
    (anomalyId: string, userId: string) => edit((s) => s.add(`${anomalyId}:${userId}`)),
    []
  );
  const restoreUser = useCallback(
    (anomalyId: string, userId: string) => edit((s) => s.delete(`${anomalyId}:${userId}`)),
    []
  );
  const restoreAll = useCallback(() => dismissedStore.write(null), []);

  return { dismissed, dismissAnomaly, dismissUser, restoreUser, restoreAll };
}
