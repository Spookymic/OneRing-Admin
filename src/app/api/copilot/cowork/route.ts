import { NextResponse } from "next/server";
import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError } from "@/lib/api-error";
import { logAudit } from "@/services/audit";
import {
  createCoworkImport,
  deleteCoworkImport,
  getCoworkImport,
  listCoworkImports,
} from "@/services/cowork";

/**
 * Copilot Cowork — données importées depuis le CSV du centre d'administration Microsoft 365
 * (aucune API Microsoft pour Cowork). Réservé aux comptes SSO (pas l'admin local).
 */

// GET /api/copilot/cowork[?id=] — historique des imports + import demandé (défaut : le plus récent)
export const GET = graphRoute({ name: "copilot/cowork GET" }, async ({ req }) => {
  const id = req.nextUrl.searchParams.get("id") ?? undefined;
  try {
    const [imports, current] = await Promise.all([listCoworkImports(), getCoworkImport(id)]);
    return { imports, current };
  } catch (error) {
    console.error("[/api/copilot/cowork GET]", error);
    throw new ApiError(500, "Erreur de lecture des imports Cowork.");
  }
});

const rowSchema = z.object({
  upn: z.string().min(1).max(320),
  displayName: z.string().max(256),
  totalTasks: z.number().finite().min(0),
  scheduledTasks: z.number().finite().min(0).nullable(),
  userTasks: z.number().finite().min(0).nullable(),
  activeDays: z.number().finite().min(0).nullable(),
  lastActivity: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

const postSchema = z.object({
  fileName: z.string().min(1).max(255),
  rows: z.array(rowSchema).min(1).max(100_000),
});

// POST /api/copilot/cowork — enregistre un import (lignes déjà normalisées côté client par parseCoworkCsv)
// Validation locale (pas l'option `body`) : l'erreur 400 renvoie le détail Zod aplati, pas une chaîne.
export const POST = graphRoute({ name: "copilot/cowork POST" }, async ({ req, actor }) => {
  const parsed = postSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const meta = await createCoworkImport({ ...parsed.data, importedBy: actor.userUpn });
    await logAudit({
      ...actor,
      action: "COWORK_USAGE_IMPORT",
      targetId: meta.id,
      targetName: meta.fileName,
      targetType: "Report",
      payloadBefore: {},
      payloadAfter: { fileName: meta.fileName, rowCount: meta.rowCount },
    });
    return meta;
  } catch (error) {
    console.error("[/api/copilot/cowork POST]", error);
    throw new ApiError(500, "Erreur lors de l'enregistrement de l'import.");
  }
});

const deleteQuery = z.object({ id: z.string().uuid() });

// DELETE /api/copilot/cowork?id= — supprime un import (ex. mauvais fichier)
export const DELETE = graphRoute(
  { name: "copilot/cowork DELETE", query: deleteQuery, invalidMessage: "id invalide" },
  async ({ query: { id }, actor }) => {
    try {
      const meta = await deleteCoworkImport(id);
      if (!meta) return NextResponse.json({ error: "Import introuvable" }, { status: 404 });
      await logAudit({
        ...actor,
        action: "COWORK_USAGE_DELETE",
        targetId: meta.id,
        targetName: meta.fileName,
        targetType: "Report",
        payloadBefore: { fileName: meta.fileName, rowCount: meta.rowCount, importedBy: meta.importedBy },
        payloadAfter: {},
      });
      return { success: true };
    } catch (error) {
      console.error("[/api/copilot/cowork DELETE]", error);
      throw new ApiError(500, "Erreur lors de la suppression.");
    }
  }
);
