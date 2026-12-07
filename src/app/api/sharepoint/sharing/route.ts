import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { errorMessage } from "@/lib/api-error";
import {
  buildDirectoryIndex, isOrphan, shareIssues, summarize, type ClassifiedShare, type DirectoryIndex, type SharingResponse,
} from "@/lib/sharing";
import { toScanInfo, toShareEntry } from "@/lib/sharing-server";
import { loadLatestEntries } from "@/services/sharing-scan";
import { listUsers } from "@/services/graph/users";

const query = z.object({ all: z.enum(["0", "1"]).default("0") });

// GET /api/sharepoint/sharing — partages de la dernière analyse terminée, classés au regard de
// l'annuaire actuel (destinataires et propriétaires supprimés ou désactivés).
export const GET = graphRoute(
  { name: "sharepoint/sharing", query, guard: "sharepoint" },
  async ({ token, query: { all } }): Promise<SharingResponse> => {
    const { scan, entries } = await loadLatestEntries();
    let directory: DirectoryIndex = buildDirectoryIndex([]);
    let directoryChecked = true;
    try {
      directory = buildDirectoryIndex(await listUsers(token));
    } catch (error) {
      directoryChecked = false;
      console.error("[/api/sharepoint/sharing] annuaire indisponible:", errorMessage(error).slice(0, 160));
    }
    const now = Date.now();
    const shares: ClassifiedShare[] = entries.map((e) => {
      const entry = toShareEntry(e);
      // Sans annuaire, « introuvable » ne veut pas dire « supprimé » : ces deux constats sont retirés.
      const issues = shareIssues(entry, directory, now).filter(
        (i) => directoryChecked || (i !== "grantee_deleted" && i !== "owner_gone")
      );
      return { ...entry, issues, orphan: isOrphan(issues) };
    });
    return {
      scan: scan ? toScanInfo(scan) : null,
      summary: summarize(shares),
      entries: all === "1" ? shares : shares.filter((s) => s.external || s.issues.length > 0),
      directoryChecked,
    };
  }
);
