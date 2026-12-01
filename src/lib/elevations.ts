/**
 * Demandes d'élévation de privilèges Intune EPM (Endpoint Privilege Management, élévations
 * « validées par le support »). Types et règles partagés client / serveur, sans dépendance serveur.
 * API Graph beta : https://learn.microsoft.com/graph/api/resources/intune-epmgraphapiservice-privilegemanagementelevationrequest
 */

export type ElevationStatus =
  | "none" | "pending" | "approved" | "denied" | "expired" | "revoked" | "completed" | "unknownFutureValue";

export interface ElevationApplication {
  fileName: string | null;
  filePath: string | null;
  fileHash: string | null;
  fileDescription: string | null;
  publisherName: string | null;
  publisherCert: string | null;
  productName: string | null;
  productVersion: string | null;
}

export interface ElevationRequest {
  id: string;
  requestedByUserId: string | null;
  requestedByUserPrincipalName: string | null;
  requestedOnDeviceId: string | null;
  deviceName: string | null;
  requestCreatedDateTime: string | null;
  requestLastModifiedDateTime: string | null;
  requestExpiryDateTime: string | null;
  requestJustification: string | null;
  applicationDetail: ElevationApplication | null;
  status: ElevationStatus;
  reviewCompletedByUserPrincipalName: string | null;
  reviewCompletedDateTime: string | null;
  reviewerJustification: string | null;
}

export interface ElevationsResponse {
  /** false : API indisponible (licence EPM absente ou permission DeviceManagementConfiguration manquante). */
  supported: boolean;
  items: ElevationRequest[];
}

export type ElevationAction = "approve" | "deny" | "revoke";

/** Justification minimale exigée pour toute décision (tracée dans Intune et dans l'audit). */
export const JUSTIFICATION_MIN = 3;
export const JUSTIFICATION_MAX = 500;

export const ELEVATION_STATUS_LABELS: Record<ElevationStatus, string> = {
  none: "—",
  pending: "En attente",
  approved: "Approuvée",
  denied: "Refusée",
  expired: "Expirée",
  revoked: "Révoquée",
  completed: "Terminée",
  unknownFutureValue: "Inconnu",
};

/** Statut affiché : une demande « en attente » dont l'échéance est passée est considérée expirée. */
export function effectiveStatus(r: ElevationRequest, now: number = Date.now()): ElevationStatus {
  if (r.status === "pending" && r.requestExpiryDateTime && new Date(r.requestExpiryDateTime).getTime() <= now) {
    return "expired";
  }
  return r.status;
}

/** Statut requis pour chaque décision. */
export const ACTION_REQUIRES: Record<ElevationAction, ElevationStatus> = {
  approve: "pending",
  deny: "pending",
  revoke: "approved",
};

export const canApply = (r: ElevationRequest, action: ElevationAction, now: number = Date.now()) =>
  effectiveStatus(r, now) === ACTION_REQUIRES[action];

export const pendingRequests = (items: readonly ElevationRequest[], now: number = Date.now()) =>
  items.filter((r) => effectiveStatus(r, now) === "pending");

/** Demandes en attente pas encore signalées à l'administrateur (notification dans l'appli). */
export const unseenPending = (items: readonly ElevationRequest[], seen: ReadonlySet<string>, now: number = Date.now()) =>
  pendingRequests(items, now).filter((r) => !seen.has(r.id));
