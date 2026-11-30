import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { resetUserPassword, getUser } from "@/services/graph/users";
import { logAudit } from "@/services/audit";

const schema = z.object({
  password: z.string().min(12, "Le mot de passe doit faire au moins 12 caractères"),
});

export const POST = graphRoute(
  { name: "users/[id]/reset-password", params: idParams, body: schema },
  async ({ token, params: { id }, body, actor }) => {
    const user = await getUser(token, id);
    await resetUserPassword(token, id, body.password);
    await logAudit({
      ...actor,
      action: "PASSWORD_RESET",
      targetId: id,
      targetName: user.displayName,
      targetType: "User",
    });
    return { success: true };
  }
);
