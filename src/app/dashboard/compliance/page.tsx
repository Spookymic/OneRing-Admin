"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Award, FileLock2, Laptop } from "lucide-react";
import { DevicesTab } from "@/components/compliance/devices-tab";
import { SecureScoreTab } from "@/components/compliance/secure-score-tab";
import { PurviewTab } from "@/components/compliance/purview-tab";

type Tab = "devices" | "score" | "purview";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "devices", label: "Postes (Intune)", icon: <Laptop className="size-4" /> },
  { id: "score", label: "Secure Score", icon: <Award className="size-4" /> },
  { id: "purview", label: "Purview", icon: <FileLock2 className="size-4" /> },
];

const isTab = (v: string | null): v is Tab => TABS.some((t) => t.id === v);

/** Conformité (lecture seule) : postes Intune, Secure Score, étiquettes Purview. Onglet dans `?tab=`. */
export default function CompliancePage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // L'onglet est dérivé de l'URL (pas d'état local) : lien profond et retour arrière cohérents.
  const param = searchParams.get("tab");
  const tab: Tab = isTab(param) ? param : "devices";

  const select = (id: Tab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (id === "devices") params.delete("tab"); else params.set("tab", id);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-2xl font-bold">Conformité</h2>
        <p className="text-sm text-foreground/50 mt-0.5">
          Vue en lecture seule de la conformité des postes, du Microsoft Secure Score et des étiquettes Purview.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 mb-4" role="tablist">
        {TABS.map(({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => select(id)}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === id ? "bg-primary text-white" : "text-foreground/60 hover:bg-foreground/5"
            }`}
          >
            {icon}{label}
          </button>
        ))}
      </div>

      {tab === "devices" && <DevicesTab />}
      {tab === "score" && <SecureScoreTab />}
      {tab === "purview" && <PurviewTab />}
    </div>
  );
}
