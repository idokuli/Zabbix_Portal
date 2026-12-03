"use client";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { Toast, type ToastState } from "@/components/ui/toast";
import {
  DataCollectionIntro,
  DataCollectionIntroButton,
  useDataCollectionIntro,
} from "../../app/components/DataCollectionIntro";
import { tabIndex } from "../../app/tabRoute";
import { CorrelationTab } from "./CorrelationTab";
import { DiscoveryTab } from "./DiscoveryTab";
import { HostGroupsTab } from "./HostGroupsTab";
import { MaintenanceTab } from "./MaintenanceTab";
import { TemplateGroupsTab } from "./TemplateGroupsTab";
import { TemplatesTab } from "./TemplatesTab";

const TAB_SLUGS = [
  "template-groups",
  "host-groups",
  "templates",
  "maintenance",
  "event-correlation",
  "discovery",
];

const DataCollectionInner = () => {
  const tab = tabIndex(TAB_SLUGS, usePathname());
  const intro = useDataCollectionIntro();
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
            <DataCollectionIntroButton onClick={intro.show} />
          </div>
        ) : (
          <DataCollectionIntro current={TAB_SLUGS[tab] ?? ""} onDismiss={intro.hide} />
        )}
        {tab === 0 && <TemplateGroupsTab showToast={showToast} />}
        {tab === 1 && <HostGroupsTab showToast={showToast} />}
        {tab === 2 && <TemplatesTab showToast={showToast} />}
        {tab === 3 && <MaintenanceTab showToast={showToast} />}
        {tab === 4 && <CorrelationTab showToast={showToast} />}
        {tab === 5 && <DiscoveryTab showToast={showToast} />}
      </div>
      <Toast state={toast} onClose={() => setToast((t) => ({ ...t, open: false }))} />
    </div>
  );
};

export const DataCollection = () => (
  <Suspense fallback={null}>
    <DataCollectionInner />
  </Suspense>
);
