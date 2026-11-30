import { format, formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";

/** Formate un nombre d'octets en unité lisible (o, Ko, Mo, Go, To…). */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return "0 o";
  const units = ["o", "Ko", "Mo", "Go", "To", "Po"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(val >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Pourcentage d'occupation borné [0,100] ; null si le quota est inconnu/0. */
export function usagePercent(used: number, allocated: number): number | null {
  if (!allocated || allocated <= 0) return null;
  return Math.min(100, Math.round((used / allocated) * 100));
}


const parse = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Date au format jj/mm/aaaa ; `empty` si absente ou invalide. */
export function formatDate(iso: string | null | undefined, empty = ""): string {
  const d = parse(iso);
  return d ? format(d, "dd/MM/yyyy") : empty;
}

/** Date et heure au format jj/mm/aaaa hh:mm. */
export function formatDateTime(iso: string | null | undefined, empty = ""): string {
  const d = parse(iso);
  return d ? format(d, "dd/MM/yyyy HH:mm") : empty;
}

/** Durée relative (« il y a 3 jours »). */
export function timeAgo(iso: string | null | undefined, empty = ""): string {
  const d = parse(iso);
  return d ? formatDistanceToNow(d, { addSuffix: true, locale: fr }) : empty;
}
