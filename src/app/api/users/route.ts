import { graphRoute } from "@/lib/api-route";
import { listUsers } from "@/services/graph/users";

export const GET = graphRoute({ name: "users" }, ({ token }) => listUsers(token));
