"use client";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import {
  ReportsIntro,
  ReportsIntroButton,
  useReportsIntro,
} from "../../app/components/ReportsIntro";
import { tabIndex } from "../../app/tabRoute";
import { NotificationsTab } from "../Metrics/NotificationsTab";
import { AuditLogTab } from "./AuditLogTab";
import { AvailabilityTab } from "./AvailabilityTab";
import { PortalActionsTab } from "./PortalActionsTab";
import { TopTriggersTab } from "./TopTriggersTab";

// Same order as the left menu; the intro box lists them in this order too.
const TAB_SLUGS = ["availability", "top-triggers", "notifications", "audit-log", "portal-actions"];

const ReportsInner = () => {
  const tab = tabIndex(TAB_SLUGS, usePathname());
  const intro = useReportsIntro();

  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
      {intro.hidden ? (
        <div className="-mt-1 mb-1 flex justify-end">
          <ReportsIntroButton onClick={intro.show} />
        </div>
      ) : (
        <ReportsIntro current={TAB_SLUGS[tab] ?? ""} onDismiss={intro.hide} />
      )}
      {tab === 0 && <AvailabilityTab />}
      {tab === 1 && <TopTriggersTab />}
      {tab === 2 && <NotificationsTab />}
      {tab === 3 && <AuditLogTab />}
      {tab === 4 && <PortalActionsTab />}
    </div>
  );
};

export const Reports = () => (
  <Suspense fallback={null}>
    <ReportsInner />
  </Suspense>
);
