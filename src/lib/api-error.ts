/** Erreur métier portant son statut HTTP, levée dans un handler et traduite par `graphRoute`. */
export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

/** Message d'une erreur inconnue (`catch (error: unknown)`). */
export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Statut HTTP Graph extrait d'un message `graphFetch` (« [403] … »), ou null. */
export function graphStatus(error: unknown): number | null {
  const m = /^\[(\d{3})\]/.exec(errorMessage(error));
  return m ? Number(m[1]) : null;
}
