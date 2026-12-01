import { toast as sonnerToast } from "sonner";

interface ToastOptions {
  title?: string;
  description?: string;
  variant?: "default" | "destructive";
  /** Bouton d'action dans le toast (ex. « Annuler » pour un rollback immédiat). */
  action?: { label: string; onClick: () => void };
}

function toast({ title, description, variant, action }: ToastOptions) {
  const opts = { description, ...(action ? { action, duration: 10_000 } : {}) };
  if (variant === "destructive") {
    sonnerToast.error(title, opts);
  } else {
    sonnerToast.success(title, opts);
  }
}

const api = { toast };

/** Référence stable : utilisable sans risque dans les dépendances d'un effet. */
export function useToast() {
  return api;
}
