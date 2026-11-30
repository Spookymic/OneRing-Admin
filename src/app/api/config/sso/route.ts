import { graphRoute } from "@/lib/api-route";

/**
 * Configuration SSO Azure AD (lecture seule, non sensible).
 * N'expose jamais le client secret.
 */
export const GET = graphRoute({ name: "config/sso GET" }, async () => {
  const base = process.env.NEXTAUTH_URL ?? "";
  return {
    tenantId: process.env.AZURE_AD_TENANT_ID ?? null,
    clientId: process.env.AZURE_AD_CLIENT_ID ?? null,
    nextAuthUrl: base || null,
    redirectUri: base ? `${base}/api/auth/callback/azure-ad` : null,
  };
});
