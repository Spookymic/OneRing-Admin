/**
 * Enrobage commun des routes API Graph.
 *
 * Centralise ce que chaque route répétait : session (401), validation Zod du corps et de la
 * requête (400), garde de rôle (403), traduction des erreurs Graph / métier et journalisation.
 *
 *   export const POST = graphRoute(
 *     { name: "users/[id]/reset-password", params: idParams, body: schema },
 *     async ({ token, params, body, actor }) => { ...; return { success: true }; }
 *   );
 *
 * Le handler renvoie soit une valeur (sérialisée en JSON, statut 200), soit une `Response`
 * pour un statut particulier. Il lève `ApiError(status, message)` pour un refus métier.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getServerSession, type Session } from "next-auth";
import { z, type ZodType } from "zod";
import { authOptions } from "@/lib/auth";
import { requireAppAdmin, requireExchangeAdmin, requireIntuneAdmin, requireRoleAdmin, requireSharePointAdmin } from "@/lib/admin-guard";
import { ApiError, errorMessage, graphStatus } from "@/lib/api-error";

/** Auteur d'une modification, au format attendu par `logAudit`. */
export interface AuditActor {
  userId: string;
  userUpn: string;
}

export const auditActor = (session: Session): AuditActor => {
  const email = session.user?.email ?? "";
  return { userId: email, userUpn: email };
};

export interface RouteContext<P, B, Q> {
  req: NextRequest;
  session: Session;
  /** Jeton Graph délégué du compte connecté. */
  token: string;
  /** Auteur pour `logAudit` (e-mail obligatoire hors GET). */
  actor: AuditActor;
  params: P;
  body: B;
  query: Q;
}

interface RouteOptions<P, B, Q> {
  /** Libellé des journaux d'erreur (ex. "users/[id]/groups POST"). */
  name: string;
  /** Paramètres dynamiques de l'URL (ex. `idParams` pour `[id]`). */
  params?: ZodType<P>;
  body?: ZodType<B>;
  query?: ZodType<Q>;
  /** Rôle exigé avant d'exécuter le handler. */
  guard?: "exchange" | "apps" | "intune" | "roles" | "sharepoint";
  /** Message renvoyé si la validation échoue (sinon, le premier message Zod). */
  invalidMessage?: string;
  /**
   * Valeur renvoyée (statut 200) quand Graph répond 403 : fonctionnalité indisponible faute de
   * droits, sans être une erreur bloquante (ex. `{ supported: false, items: [] }`).
   */
  forbidden?: unknown;
}

type Segment = { params: Promise<unknown> };

/** Paramètre `[id]` : identifiant d'objet d'annuaire (GUID) ou adresse (UPN, SMTP). */
export const idParams = z.object({ id: z.string().min(1).max(320) });
/** Paramètre `[id]` strictement GUID (objets d'annuaire). */
export const guidParams = z.object({ id: z.string().uuid("Identifiant invalide") });

const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

/** Traduit une erreur en réponse HTTP (statut Graph conservé, 500 sinon). */
export function errorResponse(error: unknown, name: string): NextResponse {
  if (error instanceof ApiError) return json({ error: error.message }, error.status);
  const message = errorMessage(error);
  if (message === "exchange_forbidden") return json({ error: message }, 403);
  const status = graphStatus(error);
  console.error(`[/api/${name}]`, message.slice(0, 300));
  return json({ error: message }, status && status >= 400 && status < 500 ? status : 500);
}

function parse<T>(schema: ZodType<T>, input: unknown, invalidMessage?: string): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ApiError(400, invalidMessage ?? parsed.error.issues[0]?.message ?? "Paramètres invalides");
  }
  return parsed.data;
}

/** Paramètres de requête non vides (une valeur vide vaut « absent », pour les `.default()` Zod). */
function queryObject(req: NextRequest): Record<string, string> {
  return Object.fromEntries([...req.nextUrl.searchParams.entries()].filter(([, v]) => v !== ""));
}

export function graphRoute<P = Record<string, never>, B = undefined, Q = undefined>(
  options: RouteOptions<P, B, Q>,
  handler: (ctx: RouteContext<P, B, Q>) => Promise<unknown>
) {
  return async (req?: NextRequest, segment?: Segment): Promise<Response> => {
    const session = await getServerSession(authOptions);
    const token = session?.accessToken;
    const mutation = req != null && req.method !== "GET";
    if (!session || !token || (mutation && !session.user?.email)) {
      return json({ error: "Non autorisé" }, 401);
    }
    try {
      const request = req as NextRequest;
      const params = options.params
        ? parse(options.params, segment ? await segment.params : {}, options.invalidMessage)
        : ({} as P);
      const body = options.body
        ? parse(options.body, await request.json().catch(() => null), options.invalidMessage)
        : (undefined as B);
      const query = options.query
        ? parse(options.query, queryObject(request), options.invalidMessage)
        : (undefined as Q);
      if (options.guard === "exchange") await requireExchangeAdmin(token);
      if (options.guard === "apps") await requireAppAdmin(token);
      if (options.guard === "intune") await requireIntuneAdmin(token);
      if (options.guard === "roles") await requireRoleAdmin(token);
      if (options.guard === "sharepoint") await requireSharePointAdmin(token);

      const result = await handler({ req: request, session, token, actor: auditActor(session), params, body, query });
      return result instanceof Response ? result : json(result ?? { success: true });
    } catch (error) {
      if (options.forbidden !== undefined && graphStatus(error) === 403) return json(options.forbidden);
      return errorResponse(error, options.name);
    }
  };
}
