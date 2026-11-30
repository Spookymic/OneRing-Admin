import { NextResponse } from "next/server";
import { z } from "zod";
import { graphRoute, idParams } from "@/lib/api-route";
import { errorMessage } from "@/lib/api-error";
import { listUserRoles, assignRole, removeRole } from "@/services/graph/roles";
import { getUser } from "@/services/graph/users";
import { logAudit } from "@/services/audit";

const roleSchema = z.object({
  roleId: z.string().uuid(),
  roleName: z.string().min(1).max(256),
  action: z.enum(["assign", "remove"]),
});

export const GET = graphRoute(
  { name: "users/[id]/roles GET", params: idParams },
  ({ token, params: { id } }) => listUserRoles(token, id)
);

export const POST = graphRoute(
  {
    name: "users/[id]/roles POST",
    params: idParams,
    body: roleSchema,
    invalidMessage: "roleId (UUID), roleName et action (assign|remove) requis",
  },
  async ({ token, params: { id }, body: { roleId, roleName, action }, actor }) => {
    try {
      const user = await getUser(token, id);

      if (action === "assign") {
        await assignRole(token, roleId, id);
      } else {
        await removeRole(token, roleId, id);
      }

      await logAudit({
        ...actor,
        action: action === "assign" ? "ROLE_ASSIGN" : "ROLE_REMOVE",
        targetId: id,
        targetName: user.displayName,
        targetType: "user",
        payloadAfter: { roleName, roleId },
      });

      return { ok: true };
    } catch (error) {
      const msg = errorMessage(error);
      if (msg.includes("403") || msg.includes("Forbidden") || msg.includes("Authorization_RequestDenied")) {
        return NextResponse.json(
          { error: "permission_denied", message: "Permission RoleManagement.ReadWrite.Directory ou Directory.ReadWrite.All requise." },
          { status: 403 }
        );
      }
      throw error;
    }
  }
);
