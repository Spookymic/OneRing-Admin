"use client";

import { useSyncExternalStore } from "react";

/**
 * Valeur persistée dans le localStorage, lue via `useSyncExternalStore` : pas de `setState` dans
 * un effet au montage, rendu serveur avec `serverValue` sans écart d'hydratation, et toutes les
 * instances du hook (et les autres onglets) se mettent à jour à chaque écriture.
 * Si le stockage est indisponible (navigation privée…), la valeur vit en mémoire.
 */
export function createLocalStore<T>(key: string, parse: (raw: string | null) => T, serverValue: T) {
  const listeners = new Set<() => void>();
  let memoryRaw: string | null = null;
  let cache: { raw: string | null; value: T } | null = null;

  const read = (): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return memoryRaw;
    }
  };

  const getSnapshot = (): T => {
    const raw = read();
    if (!cache || cache.raw !== raw) cache = { raw, value: parse(raw) };
    return cache.value;
  };

  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    const onStorage = (e: StorageEvent) => { if (e.key === key) onChange(); };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener("storage", onStorage);
    };
  };

  /** Écrit la valeur brute (`null` = suppression) et prévient les abonnés. */
  const write = (raw: string | null) => {
    memoryRaw = raw;
    try {
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
    } catch {
      // stockage indisponible : la valeur reste en mémoire
    }
    listeners.forEach((l) => l());
  };

  const useValue = () => useSyncExternalStore(subscribe, getSnapshot, () => serverValue);

  return { useValue, write, getSnapshot };
}

const noopSubscribe = () => () => {};

/** Vrai une fois côté client (après hydratation), faux au rendu serveur. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
