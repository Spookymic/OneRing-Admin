import { NextResponse } from "next/server";
import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { requireExchangeAdmin } from "@/lib/admin-guard";
import { listGroups, createGroup } from "@/services/graph/groups";
import { logAudit } from "@/services/audit";
import { createDistributionGroup } from "@/services/exchange/distribution-groups";

export const GET = graphRoute({ name: "groups GET" }, ({ token }) => listGroups(token));

const createSchema = z.object({
  displayName: z.string().min(1).max(256),
  description: z.string().max(1024).optional(),
  groupType: z.enum(["unified", "security", "distribution"]),
  mailNickname: z.string().min(1).max(64).regex(/^[a-zA-Z0-9._-]+$/),
});

export const POST = graphRoute(
  { name: "groups POST", body: createSchema },
  async ({ token, body, actor }) => {
    // Listes de distribution : vraie DL via pont Exchange (Graph ne crée pas de DL classique).
    if (body.groupType === "distribution") {
      await requireExchangeAdmin(token);
      const dl = await createDistributionGroup({
        displayName: body.displayName,
        alias: body.mailNickname,
      });
      await logAudit({
        ...actor,
        action: "DL_CREATE",
        targetId: dl.id,
        targetName: dl.displayName,
        targetType: "Group",
        payloadBefore: {},
        payloadAfter: { mail: dl.mail, alias: body.mailNickname },
      });
      return NextResponse.json(dl, { status: 201 });
    }

    const group = await createGroup(token, body);
    await logAudit({
      ...actor,
      action: "GROUP_CREATE",
      targetId: group.id,
      targetName: group.displayName,
      targetType: "Group",
      payloadBefore: {},
      payloadAfter: { groupType: body.groupType, mailNickname: body.mailNickname },
    });
    return NextResponse.json(group, { status: 201 });
  }
);
