import { NextResponse } from "next/server";
import { z } from "zod";
import { graphRoute } from "@/lib/api-route";
import { listSharedMailboxes, createSharedMailbox } from "@/services/exchange/shared-mailboxes";
import { logAudit } from "@/services/audit";

export const GET = graphRoute({ name: "mailboxes GET" }, () => listSharedMailboxes());

const createSchema = z.object({
  displayName: z.string().min(1).max(256),
  alias: z.string().min(1).max(64).regex(/^[a-zA-Z0-9._-]+$/),
});

// Canal app-only : on réimpose les droits du compte connecté (cf. ADR-001 §4)
export const POST = graphRoute(
  { name: "mailboxes POST", body: createSchema, guard: "exchange" },
  async ({ body, actor }) => {
    const mailbox = await createSharedMailbox(body);
    await logAudit({
      ...actor,
      action: "SHARED_MAILBOX_CREATE",
      targetId: mailbox.id,
      targetName: mailbox.displayName,
      targetType: "Mailbox",
      payloadBefore: {},
      payloadAfter: { mail: mailbox.mail, alias: body.alias },
    });
    return NextResponse.json(mailbox, { status: 201 });
  }
);
