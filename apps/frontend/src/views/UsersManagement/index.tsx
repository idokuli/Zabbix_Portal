"use client";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { Toast, type ToastState } from "@/components/ui/toast";
import { tabIndex } from "../../app/tabRoute";
import { ApiTokensTab } from "./ApiTokensTab";
import { AuthenticationTab } from "./AuthenticationTab";
import { NotificationMediaTab } from "./NotificationMediaTab";
import { RolesTab } from "./RolesTab";
import { UserGroupsTab } from "./UserGroupsTab";
import {
  useZabbixAccessIntro,
  ZabbixAccessIntro,
  ZabbixAccessIntroButton,
} from "./ZabbixAccessIntro";

const TAB_SLUGS = ["user-groups", "roles", "api-tokens", "authentication", "media"];

const UsersManagementInner = () => {
  const tab = tabIndex(TAB_SLUGS, usePathname());
  const intro = useZabbixAccessIntro();
  const [toast, setToast] = useState<ToastState>({ open: false, message: "", severity: "success" });
  // Stable identity is load-bearing — see Administration/index.tsx's showToast
  // for why: without useCallback, a failed load() in any tab would recreate
  // showToast, recreate that tab's load(), and re-fire its fetch effect in an
  // infinite loop (most visibly when a user lacks permission for the tab, since
  // every retry then reliably fails too).
  const showToast = useCallback(
    (message: string, sev: "success" | "error") => setToast({ open: true, message, severity: sev }),
    [],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
        {intro.hidden ? (
          <div className="-mt-1 mb-1 flex justify-end">
            <ZabbixAccessIntroButton onClick={intro.show} />
          </div>
        ) : (
          <ZabbixAccessIntro current={TAB_SLUGS[tab] ?? ""} onDismiss={intro.hide} />
        )}
        {tab === 0 && <UserGroupsTab showToast={showToast} />}
        {tab === 1 && <RolesTab showToast={showToast} />}
        {tab === 2 && <ApiTokensTab showToast={showToast} />}
        {tab === 3 && <AuthenticationTab showToast={showToast} part="portal" />}
        {tab === 4 && <NotificationMediaTab showToast={showToast} />}
      </div>
      <Toast state={toast} onClose={() => setToast((t) => ({ ...t, open: false }))} />
    </div>
  );
};

export const UsersManagement = () => (
  <Suspense fallback={null}>
    <UsersManagementInner />
  </Suspense>
);
