import { NextResponse } from "next/server";
import { graphRoute, idParams } from "@/lib/api-route";
import { errorMessage } from "@/lib/api-error";
import { listUserSignInLogs } from "@/services/graph/users";

export const GET = graphRoute(
  { name: "users/[id]/signin-logs GET", params: idParams },
  async ({ token, params: { id } }) => {
    try {
      return await listUserSignInLogs(token, id);
    } catch (error) {
      const msg = errorMessage(error);
      // 403 = permission AuditLog.Read.All manquante
      if (msg.includes("403") || msg.includes("Authorization_RequestDenied") || msg.includes("Forbidden")) {
        return NextResponse.json(
          { error: "permission_denied", message: "La permission AuditLog.Read.All est requise dans l'enregistrement Azure AD." },
          { status: 403 }
        );
      }
      throw error;
    }
  }
);
