import { graphRoute } from "@/lib/api-route";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";
import { listDeletedUsers } from "@/services/graph/directory";

// GET /api/directory/deleted-users — corbeille Azure AD (comptes supprimés < 30 j)
export const GET = graphRoute({ name: "directory/deleted-users GET" }, async ({ token }) => {
  try {
    const users = await listDeletedUsers(token);
    return { supported: true, users };
  } catch (error) {
    if (graphStatus(error) === 403) return { supported: false, users: [] };
    console.error("[/api/directory/deleted-users GET]", errorMessage(error));
    throw new ApiError(500, "Erreur lors de la lecture de la corbeille.");
  }
});
