import { graphRoute } from "@/lib/api-route";
import { listSubscribedSkus } from "@/services/graph/licenses";

export const GET = graphRoute({ name: "licenses" }, ({ token }) => listSubscribedSkus(token));
