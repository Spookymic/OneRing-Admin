import type { NextAuthOptions } from "next-auth";
import AzureADProvider from "next-auth/providers/azure-ad";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { verifyTotp } from "@/lib/totp";
import { decryptSecret } from "@/lib/crypto";
import { SIGNIN_ROLES, hasAnyRole } from "@/lib/admin-roles";
import { listMyRoleTemplateIds } from "@/services/graph/roles";

// Hash bcrypt (coût 12) constant, comparé quand aucun compte ne correspond, pour uniformiser
// le temps de réponse du login local (défense anti-énumération par timing).
const DUMMY_BCRYPT_HASH = "$2a$12$nP6PC5kY1wVSjat3gawJEO3UC7m1EjurnXoXbufqcE0b006tXokBy";


/**
 * Permissions déléguées optionnelles, demandées seulement pour les fonctions activées dans
 * GRAPH_FEATURES (liste séparée par des virgules), une fois le consentement administrateur accordé
 * dans Entra. Sans consentement, les demander bloquerait la connexion des comptes qui ne peuvent
 * pas consentir eux-mêmes.
 */
const OPTIONAL_SCOPES: Record<string, string[]> = {
  epm: ["DeviceManagementConfiguration.ReadWrite.All"],
  roles: ["RoleManagement.ReadWrite.Directory"],
  compliance: [
    "DeviceManagementConfiguration.Read.All",
    "SecurityEvents.Read.All",
    "SensitivityLabel.Read",
    "InformationProtectionPolicy.Read",
    "RecordsManagement.Read.All",
  ],
};
const enabledFeatures = (process.env.GRAPH_FEATURES ?? "").split(",").map((f) => f.trim().toLowerCase());
const EXTRA_SCOPES = [...new Set(enabledFeatures.flatMap((f) => OPTIONAL_SCOPES[f] ?? []))]
  .map((scope) => " " + scope)
  .join("");

export const authOptions: NextAuthOptions = {
  providers: [
    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID!,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET!,
      tenantId: process.env.AZURE_AD_TENANT_ID!,
      authorization: {
        params: {
          scope:
            "openid profile email offline_access User.ReadWrite.All Group.ReadWrite.All GroupMember.ReadWrite.All Directory.ReadWrite.All Organization.Read.All MailboxSettings.ReadWrite UserAuthenticationMethod.Read.All AuditLog.Read.All Application.Read.All Reports.Read.All Policy.Read.All IdentityRiskEvent.Read.All Device.ReadWrite.All DeviceManagementManagedDevices.ReadWrite.All DeviceManagementServiceConfig.ReadWrite.All" + EXTRA_SCOPES,
        },
      },
    }),
    // Compte administrateur local — accès de secours, gestion de l'application uniquement (aucun accès Graph).
    CredentialsProvider({
      id: "local",
      name: "Compte local",
      credentials: {
        username: { label: "Identifiant", type: "text" },
        password: { label: "Mot de passe", type: "password" },
        totp: { label: "Code 2FA", type: "text" },
      },
      async authorize(creds) {
        if (!creds?.username || !creds?.password) return null;
        const admin = await prisma.localAdmin.findUnique({ where: { username: creds.username } });
        if (!admin) {
          // Comparaison factice à coût constant : évite l'énumération d'identifiants par timing
          // (sinon un compte inexistant répond nettement plus vite qu'un compte existant).
          await bcrypt.compare(creds.password, DUMMY_BCRYPT_HASH);
          return null;
        }
        // Verrouillage anti-brute-force
        if (admin.lockedUntil && admin.lockedUntil > new Date()) return null;
        const passwordOk = await bcrypt.compare(creds.password, admin.passwordHash);
        // Si la 2FA est active, le code TOTP doit également être valide
        const totpOk = admin.totpEnabled
          ? verifyTotp(creds.totp ?? "", decryptSecret(admin.totpSecret ?? ""))
          : true;
        const ok = passwordOk && totpOk;
        if (!ok) {
          const failed = admin.failedAttempts + 1;
          await prisma.localAdmin.update({
            where: { id: admin.id },
            data: {
              failedAttempts: failed,
              // 5 échecs → verrouillage 15 min
              lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
            },
          });
          return null;
        }
        if (admin.failedAttempts > 0 || admin.lockedUntil) {
          await prisma.localAdmin.update({
            where: { id: admin.id },
            data: { failedAttempts: 0, lockedUntil: null },
          });
        }
        return { id: admin.id, name: admin.username, email: admin.username };
      },
    }),
  ],
  callbacks: {
    async signIn({ account }) {
      // Compte local : validé par le provider credentials (authorize)
      if (account?.provider === "local") return true;
      if (!account?.access_token) return false;

      try {
        // Accès réservé aux comptes détenant un rôle d'administration (src/lib/admin-roles.ts)
        const roleIds = await listMyRoleTemplateIds(account.access_token);
        return hasAnyRole(roleIds, SIGNIN_ROLES) ? true : "/auth/error?error=AccessDenied";
      } catch {
        return "/auth/error?error=RoleCheckFailed";
      }
    },

    async jwt({ token, account, profile, user }) {
      if (account?.provider === "local") {
        token.role = "local";
        token.accessToken = undefined;
        if (user?.email) token.email = user.email;
      }
      if (account?.access_token) {
        token.accessToken = account.access_token;
        token.role = "graph";
      }
      if (profile?.email) {
        token.email = profile.email;
      }
      return token;
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken as string | undefined;
      session.role = token.role as "graph" | "local" | undefined;
      if (session.user && token.email) {
        session.user.email = token.email as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8h max absolu — l'inactivité est gérée côté client
  },
  // Cookie de session explicitement en SameSite=Lax + HttpOnly + Secure (prod).
  // Lax bloque l'envoi du cookie sur les requêtes de mutation cross-site → protection CSRF.
  // Ces valeurs correspondent aux défauts NextAuth, rendus explicites (défense en profondeur).
  cookies: {
    sessionToken: {
      name: `${process.env.NODE_ENV === "production" ? "__Secure-" : ""}next-auth.session-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
};
