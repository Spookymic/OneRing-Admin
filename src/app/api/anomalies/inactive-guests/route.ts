import { graphRoute } from "@/lib/api-route";
import { graphFetchAll } from "@/lib/graph";

interface RawGuest {
  id: string;
  displayName: string;
  userPrincipalName: string;
  mail: string | null;
  createdDateTime: string | null;
  signInActivity?: {
    lastSignInDateTime?: string | null;
    lastNonInteractiveSignInDateTime?: string | null;
  } | null;
}

/**
 * Invités (userType Guest) inactifs : sans connexion depuis `days` jours (ou jamais).
 * Basé sur signInActivity → best-effort (Entra Premium). { supported:false } sinon.
 */
export const GET = graphRoute({ name: "anomalies/inactive-guests GET" }, async ({ req, token }) => {
  const days = Number(req.nextUrl.searchParams.get("days")) || 90;
  const cutoff = Date.now() - days * 86_400_000;

  let guests: RawGuest[];
  try {
    guests = await graphFetchAll<RawGuest>(
      token,
      "/users?$filter=userType eq 'Guest'&$select=id,displayName,userPrincipalName,mail,createdDateTime,signInActivity&$top=999",
      { headers: { ConsistencyLevel: "eventual" } }
    );
  } catch {
    // Toute erreur (pas seulement 403) → fonctionnalité indisponible.
    return { supported: false, days, guests: [] };
  }

  const inactive = guests
    .map((g) => {
      const dates = [g.signInActivity?.lastSignInDateTime, g.signInActivity?.lastNonInteractiveSignInDateTime]
        .filter(Boolean)
        .map((d) => new Date(d as string).getTime());
      const lastSignIn = dates.length ? Math.max(...dates) : null;
      return { g, lastSignIn };
    })
    .filter(({ lastSignIn }) => lastSignIn === null || lastSignIn < cutoff)
    .map(({ g, lastSignIn }) => ({
      id: g.id,
      displayName: g.displayName,
      userPrincipalName: g.userPrincipalName,
      mail: g.mail,
      createdDateTime: g.createdDateTime,
      lastSignIn: lastSignIn ? new Date(lastSignIn).toISOString() : null,
    }))
    .sort((a, b) => (a.lastSignIn ?? "").localeCompare(b.lastSignIn ?? ""));

  return { supported: true, days, guests: inactive };
});
