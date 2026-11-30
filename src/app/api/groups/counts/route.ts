import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { listGroupCounts } from "@/services/graph/groups";

const schema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
});

export const POST = graphRoute(
  { name: "groups/counts POST", body: schema },
  ({ token, body }) => listGroupCounts(token, body.ids)
);
