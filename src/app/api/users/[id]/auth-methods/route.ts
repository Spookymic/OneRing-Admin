import { graphRoute, idParams } from "@/lib/api-route";
import { getUserAuthMethods } from "@/services/graph/users";

export const GET = graphRoute(
  { name: "users/[id]/auth-methods GET", params: idParams },
  ({ token, params: { id } }) => getUserAuthMethods(token, id)
);
