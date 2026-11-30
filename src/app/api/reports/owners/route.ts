import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage } from "@/lib/api-error";
import { graphBatch } from "@/lib/graph";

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
    .max(2000),
});

export interface ReportOwner {
  id: string;
  displayName: string;
  mail: string | null;
}

export interface OwnersReportEntity {
  id: string;
  name: string;
  type: string;
  owners: ReportOwner[];
}

export const POST = graphRoute(
  { name: "reports/owners POST", body: schema },
  async ({ token, body }) => {
    try {
      const requests = body.entities.map((e) => ({
        id: e.id,
        url: `/groups/${encodeURIComponent(e.id)}/owners?$select=id,displayName,mail&$top=100`,
      }));
      const results = await graphBatch<{ value?: ReportOwner[] }>(token, requests);

      const entities: OwnersReportEntity[] = body.entities.map((e) => {
        const res = results[e.id];
        const owners = (res?.status === 200 ? res.body?.value ?? [] : []).map((o) => ({
          id: o.id,
          displayName: o.displayName ?? "",
          mail: o.mail ?? null,
        }));
        return { id: e.id, name: e.name, type: e.type, owners };
      });

      return { entities };
    } catch (error) {
      console.error("[/api/reports/owners POST]", errorMessage(error));
      throw new ApiError(500, "Erreur lors de la génération du rapport.");
    }
  }
);
