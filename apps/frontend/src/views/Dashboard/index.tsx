"use client";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { tabIndex } from "../../app/tabRoute";
import { GraphsTab } from "./GraphsTab";
import { HostMetricsTab } from "./HostMetricsTab";

const TAB_SLUGS = ["graphs", "host-metrics"];

const DashboardInner = () => {
  const tab = tabIndex(TAB_SLUGS, usePathname());

  return (
    <div>
      {tab === 0 && <GraphsTab />}
      {tab === 1 && <HostMetricsTab />}
    </div>
  );
};

export const Dashboard = () => (
  <Suspense fallback={null}>
    <DashboardInner />
  </Suspense>
);
