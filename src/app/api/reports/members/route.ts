import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { listGroupMembersDetailed, type ReportMember } from "@/services/graph/groups";

const schema = z.object({
  entities: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().default(""),
        type: z.string().default(""),
      })
    )
    .min(1)
    .max(500),
});

export interface MembersReportEntity {
  id: string;
  name: string;
  type: string;
  members: ReportMember[];
  error?: string;
}

/** Exécute des tâches par lots pour limiter la concurrence côté Graph. */
async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    const chunk = items.slice(i, i + size);
    out.push(...(await Promise.all(chunk.map(fn))));
  }
  return out;
}

// Une erreur par groupe n'interrompt pas le rapport : elle est renvoyée dans l'entité concernée.
export const POST = graphRoute(
  { name: "reports/members POST", body: schema },
  async ({ token, body }) => {
    const entities = await inBatches(body.entities, 5, async (e): Promise<MembersReportEntity> => {
      try {
        const members = await listGroupMembersDetailed(token, e.id);
        return { id: e.id, name: e.name, type: e.type, members };
      } catch (err) {
        return { id: e.id, name: e.name, type: e.type, members: [], error: err instanceof Error ? err.message : "Erreur" };
      }
    });
    return { entities };
  }
);
