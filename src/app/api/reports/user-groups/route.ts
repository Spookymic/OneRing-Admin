import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { listUserMemberOf, type M365UserGroup } from "@/services/graph/users";

const schema = z.object({
  users: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().default(""),
        upn: z.string().default(""),
      })
    )
    .min(1)
    .max(500),
});

export interface UserGroupsReportEntity {
  id: string;
  name: string;
  upn: string;
  groups: M365UserGroup[];
  error?: string;
}

async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return out;
}

// Une erreur par utilisateur n'interrompt pas le rapport : elle est renvoyée dans l'entité concernée.
export const POST = graphRoute(
  { name: "reports/user-groups POST", body: schema },
  async ({ token, body }) => {
    const entities = await inBatches(body.users, 5, async (u): Promise<UserGroupsReportEntity> => {
      try {
        const groups = await listUserMemberOf(token, u.id);
        return { id: u.id, name: u.name, upn: u.upn, groups };
      } catch (err) {
        return { id: u.id, name: u.name, upn: u.upn, groups: [], error: err instanceof Error ? err.message : "Erreur" };
      }
    });
    return { entities };
  }
);
