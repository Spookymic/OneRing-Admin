import { Notice } from "@/components/ui/notice";
import type { Section } from "@/lib/compliance";

interface Props<T> {
  section: Section<T>;
  /** Nom de la fonctionnalité (« Stratégies de conformité »). */
  label: string;
  /** Permission(s) déléguée(s) optionnelle(s) à ajouter (`GRAPH_FEATURES=compliance`). */
  permissions?: string[];
  /** Explication spécifique quand la permission n'est pas en cause (rôle, licence). */
  hint?: React.ReactNode;
  className?: string;
}

const codeList = (items: string[]) =>
  items.map((p, i) => (
    <span key={p}>{i > 0 ? (i === items.length - 1 ? " ou " : ", ") : ""}<code>{p}</code></span>
  ));

/** Bandeau d'une section indisponible (permission, rôle ou licence manquant, ou erreur Graph). */
export function SectionNotice<T>({ section, label, permissions, hint, className = "mb-4" }: Props<T>) {
  if (section.status === "ok") return null;
  if (section.status === "error") {
    return (
      <Notice variant="error" className={className}>
        {label} : erreur Graph — {section.message}
      </Notice>
    );
  }
  return (
    <Notice className={className}>
      <strong>{label} indisponible.</strong>{" "}
      {permissions?.length ? (
        <>
          Ajouter la permission déléguée {codeList(permissions)} à l&apos;inscription d&apos;app, accorder le
          consentement administrateur, ajouter <code>compliance</code> à <code>GRAPH_FEATURES</code>, puis se reconnecter.
        </>
      ) : null}
      {hint && <> {hint}</>}
    </Notice>
  );
}
