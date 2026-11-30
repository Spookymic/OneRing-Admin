/** Entrée de l'historique d'audit telle que renvoyée par GET /api/audit (dates sérialisées). */

/** Payload libre d'une entrée d'audit (valeurs simples, lues pour les descriptions). */
export type AuditPayload = Record<string, string | number | boolean | null | undefined>;

export interface AuditLogEntry {
  id: string;
  userId: string;
  userUpn: string;
  action: string;
  targetId: string;
  targetName: string;
  targetType: string;
  payloadBefore: AuditPayload | null;
  payloadAfter: AuditPayload | null;
  isRolledBack: boolean;
  rolledBackAt: string | null;
  createdAt: string;
}
