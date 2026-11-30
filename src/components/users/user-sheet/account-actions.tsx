"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Power, PowerOff, UserMinus, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OffboardingDialog } from "@/components/users/offboarding-dialog";
import { usersQuery } from "@/hooks/use-directory";
import { useToast } from "@/hooks/use-toast";
import { useAdminSettings } from "@/lib/admin-settings";
import { apiFetch } from "@/lib/api";
import type { M365User } from "@/services/graph/users";

/**
 * État activé/désactivé du compte (affiché dans l'en-tête et piloté par les actions).
 * Resynchronisé sur `user.accountEnabled` quand l'utilisateur ou sa valeur change.
 */
export function useAccountEnabled(user: M365User) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [currentEnabled, setCurrentEnabled] = useState(user.accountEnabled);
  // Confirmation en ligne pour désactiver/réactiver
  const [confirmDisable, setConfirmDisable] = useState(false);

  // Réinitialisation pendant le rendu (et non dans un effet) quand l'utilisateur change
  const [syncedWith, setSyncedWith] = useState({ id: user.id, accountEnabled: user.accountEnabled });
  if (syncedWith.id !== user.id || syncedWith.accountEnabled !== user.accountEnabled) {
    setSyncedWith({ id: user.id, accountEnabled: user.accountEnabled });
    setCurrentEnabled(user.accountEnabled);
    setConfirmDisable(false);
  }

  const toggleEnabled = useMutation({
    mutationFn: (enabled: boolean) =>
      apiFetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountEnabled: enabled }),
      }),
    onSuccess: (_, enabled) => {
      setCurrentEnabled(enabled);
      setConfirmDisable(false);
      queryClient.invalidateQueries({ queryKey: usersQuery.queryKey });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      toast({ title: enabled ? "Compte réactivé" : "Compte désactivé" });
    },
    onError: (err: Error) =>
      toast({ title: "Erreur", description: err.message, variant: "destructive" }),
  });

  return { currentEnabled, confirmDisable, setConfirmDisable, toggleEnabled };
}

export type AccountEnabledState = ReturnType<typeof useAccountEnabled>;

interface AccountActionsProps {
  user: M365User;
  account: AccountEnabledState;
  onResetPassword?: () => void;
}

/** Boutons d'action du compte : réinitialisation du mot de passe, (dés)activation, suppression, offboarding. */
export function AccountActions({ user, account, onResetPassword }: AccountActionsProps) {
  const { settings } = useAdminSettings();
  const [offboardOpen, setOffboardOpen] = useState(false);
  const { currentEnabled, confirmDisable, setConfirmDisable, toggleEnabled } = account;

  return (
    <>
      {/* Boutons d'action */}
      <div className="pt-2 flex flex-wrap gap-2">
        {!settings.hidePasswordReset && onResetPassword && (
          <Button size="sm" variant="outline" className="text-xs h-7" onClick={onResetPassword}>
            <KeyRound className="h-3 w-3 mr-1" />
            Réinit. mot de passe
          </Button>
        )}
        {settings.showDisableUser && (
          confirmDisable ? (
            <div className="flex items-center gap-1">
              <span className="text-xs text-foreground/60">Confirmer ?</span>
              <Button
                size="sm"
                variant={currentEnabled ? "destructive" : "default"}
                className="text-xs h-7"
                onClick={() => toggleEnabled.mutate(!currentEnabled)}
                disabled={toggleEnabled.isPending}
              >
                {toggleEnabled.isPending ? "..." : "Oui"}
              </Button>
              <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setConfirmDisable(false)}>
                Non
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className={`text-xs h-7 ${currentEnabled ? "text-red-600 border-red-200 dark:border-red-900 hover:bg-red-50 dark:bg-red-950/40" : "text-green-600 dark:text-green-400 border-green-200 dark:border-green-900 hover:bg-green-50 dark:bg-green-950/40"}`}
              onClick={() => setConfirmDisable(true)}
            >
              {currentEnabled ? <PowerOff className="h-3 w-3 mr-1" /> : <Power className="h-3 w-3 mr-1" />}
              {currentEnabled ? "Désactiver" : "Réactiver"}
            </Button>
          )
        )}
        {settings.showDeleteUser && (
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-7 text-red-600 border-red-200 dark:border-red-900 hover:bg-red-50 dark:bg-red-950/40"
            onClick={() =>
              window.open(
                `https://entra.microsoft.com/#view/Microsoft_AAD_UsersAndTenants/UserProfileMenuBlade/~/overview/userId/${user.id}`,
                "_blank"
              )
            }
          >
            <UserX className="h-3 w-3 mr-1" />
            Supprimer
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          className="text-xs h-7 text-red-600 border-red-200 dark:border-red-900 hover:bg-red-50 dark:bg-red-950/40"
          onClick={() => setOffboardOpen(true)}
        >
          <UserMinus className="h-3 w-3 mr-1" />
          Offboarder
        </Button>
      </div>
      {offboardOpen && (
        <OffboardingDialog user={user} open={offboardOpen} onClose={() => setOffboardOpen(false)} />
      )}
    </>
  );
}
