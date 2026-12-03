"use client";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { Toast, type ToastState } from "@/components/ui/toast";
import { tabIndex } from "../../app/tabRoute";
import { AuthenticationTab } from "../UsersManagement/AuthenticationTab";
import {
  AdministrationIntro,
  AdministrationIntroButton,
  useAdministrationIntro,
} from "./AdministrationIntro";
import { HousekeepingTab } from "./HousekeepingTab";
import { MacrosTab } from "./MacrosTab";
import { ProxiesTab } from "./ProxiesTab";
import { ProxyGroupsTab } from "./ProxyGroupsTab";

const TAB_SLUGS = ["proxies", "proxy-groups", "macros", "housekeeping", "authentication"];

const AdministrationInner = () => {
  const tab = tabIndex(TAB_SLUGS, usePathname());
  const intro = useAdministrationIntro();
  const [toast, setToast] = useState<ToastState>({ open: false, message: "", severity: "success" });
  // Stable identity is load-bearing: each tab's data-loading useCallback depends
  // on showToast, so a fresh function reference here on every render would give
  // that useCallback a new identity too, re-firing its fetch-on-mount effect —
  // harmless while every load() succeeds (this component doesn't re-render on
  // its own), but the moment a load() fails and calls showToast(), the toast
  // state update re-renders this component, which — without useCallback — would
  // recreate showToast, recreate the tab's load(), re-fire the effect, fail
  // again, call showToast again... an infinite request loop. Exactly what
  // happens when a user without the right role hits an admin-only tab: every
  // attempt reliably 403s, so nothing ever breaks the cycle.
  const showToast = useCallback(
    (message: string, sev: "success" | "error") => setToast({ open: true, message, severity: sev }),
    [],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
        {intro.hidden ? (
          <div className="-mt-1 mb-1 flex justify-end">
            <AdministrationIntroButton onClick={intro.show} />
          </div>
        ) : (
          <AdministrationIntro current={TAB_SLUGS[tab] ?? ""} onDismiss={intro.hide} />
        )}
        {tab === 0 && <ProxiesTab showToast={showToast} />}
        {tab === 1 && <ProxyGroupsTab showToast={showToast} />}
        {tab === 2 && <MacrosTab showToast={showToast} />}
        {tab === 3 && <HousekeepingTab showToast={showToast} />}
        {tab === 4 && <AuthenticationTab showToast={showToast} part="zabbix" />}
      </div>
      <Toast state={toast} onClose={() => setToast((t) => ({ ...t, open: false }))} />
    </div>
  );
};

export const Administration = () => (
  <Suspense fallback={null}>
    <AdministrationInner />
  </Suspense>
);
