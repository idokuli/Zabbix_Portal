"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { AlertRulesTab } from "./AlertRulesTab";
import { ItemHistoryTab } from "./ItemHistoryTab";
import { LatestDataTab } from "./LatestDataTab";
import { NotificationsTab } from "./NotificationsTab";
import { ProblemHistoryTab } from "./ProblemHistoryTab";
import { ProblemsTab } from "./ProblemsTab";

// One view serves several URLs: the tab is chosen by the page's path, not a query string.
const PATH_TABS: Record<string, number> = {
  "/problems": 0,
  "/monitoring/notifications": 1,
  "/monitoring/item-graphs": 2,
  "/alerts/rules": 3,
  "/monitoring/problem-history": 4,
  "/monitoring/latest-data": 5,
};

const MetricsInner = () => {
  const searchParams = useSearchParams();
  const tab = PATH_TABS[usePathname() ?? ""] ?? 0;

  return (
    <div>
      {tab === 0 && <ProblemsTab initialHost={searchParams.get("host") ?? ""} />}
      {tab === 1 && <NotificationsTab />}
      {tab === 2 && <ItemHistoryTab />}
      {tab === 3 && <AlertRulesTab />}
      {tab === 4 && <ProblemHistoryTab />}
      {tab === 5 && <LatestDataTab />}
    </div>
  );
};

export const Metrics = () => (
  <Suspense fallback={null}>
    <MetricsInner />
  </Suspense>
);
