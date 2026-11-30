import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { getObjectCreator } from "@/services/graph/directory";

const querySchema = z.object({
  id: z.string().min(1),
  type: z.string().optional(),
});

// GET /api/directory/creator?id=<objectId>&type=user|group
export const GET = graphRoute(
  { name: "directory/creator", query: querySchema, invalidMessage: "id requis" },
  ({ token, query }) => getObjectCreator(token, query.id, query.type === "group" ? "group" : "user")
);
