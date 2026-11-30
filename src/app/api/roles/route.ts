import { graphRoute } from "@/lib/api-route";
import { listDirectoryRoles } from "@/services/graph/roles";

export const GET = graphRoute({ name: "roles GET" }, ({ token }) => listDirectoryRoles(token));
