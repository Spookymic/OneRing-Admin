import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { updateUserEnabled, getUser } from "@/services/graph/users";
import { logAudit } from "@/services/audit";

const patchSchema = z.object({ accountEnabled: z.boolean() });

export const PATCH = graphRoute(
  { name: "users/[id] PATCH", params: idParams, body: patchSchema, invalidMessage: "accountEnabled (boolean) requis" },
  async ({ token, params: { id }, body: { accountEnabled }, actor }) => {
    const user = await getUser(token, id);
    await updateUserEnabled(token, id, accountEnabled);

    await logAudit({
      ...actor,
      action: accountEnabled ? "ACCOUNT_ENABLE" : "ACCOUNT_DISABLE",
      targetId: id,
      targetName: user.displayName,
      targetType: "user",
      payloadBefore: { accountEnabled: !accountEnabled },
      payloadAfter: { accountEnabled },
    });

    return { ok: true };
  }
);
