"use client";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toast, type ToastState } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { AlertsIntro, AlertsIntroButton, useAlertsIntro } from "../../app/components/AlertsIntro";
import { lastSegment } from "../../app/tabRoute";
import { ActionsPanel } from "./ActionsPanel";
import { MediaTypesTab } from "./MediaTypesTab";
import { NotificationHistoryTab } from "./NotificationHistoryTab";
import { ScriptsTab } from "./ScriptsTab";

// Same eight pages and URLs as before, regrouped so they scan as three things: what Zabbix does
// (actions by event source), how it delivers (media types, scripts) and the portal's own history.
const GROUPS = [
  {
    id: "actions",
    label: "Actions",
    tabs: [
      { slug: "trigger-actions", label: "Trigger" },
      { slug: "service-actions", label: "Service" },
      { slug: "discovery-actions", label: "Discovery" },
      { slug: "autoregistration", label: "Autoregistration" },
      { slug: "internal", label: "Internal" },
    ],
  },
  {
    id: "delivery",
    label: "Delivery",
    tabs: [
      { slug: "media-types", label: "Media types" },
      { slug: "scripts", label: "Scripts" },
    ],
  },
  { id: "history", label: "History", tabs: [{ slug: "notification-history", label: "History" }] },
];

const ALL_SLUGS = GROUPS.flatMap((g) => g.tabs.map((t) => t.slug));

const AlertsManagementInner = () => {
  const pathname = usePathname();
  const router = useRouter();

  const slug = lastSegment(pathname);
  const tab = ALL_SLUGS.includes(slug) ? slug : (ALL_SLUGS[0] ?? "");
  const group = GROUPS.find((g) => g.tabs.some((t) => t.slug === tab)) ?? GROUPS[0];
  const intro = useAlertsIntro();

  const go = (next: string) => router.replace(`/alerts/actions/${next}`, { scroll: false });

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
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Tabs
              value={group?.id}
              onValueChange={(id) => go(GROUPS.find((g) => g.id === id)?.tabs[0]?.slug ?? tab)}
            >
              <TabsList className="mb-3">
                {GROUPS.map((g) => (
                  <TabsTrigger key={g.id} value={g.id}>
                    {g.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            {group && group.tabs.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {group.tabs.map((t) => (
                  <button
                    key={t.slug}
                    type="button"
                    aria-pressed={t.slug === tab}
                    onClick={() => go(t.slug)}
                    className={cn(
                      "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      t.slug === tab
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-border text-text-muted hover:bg-surface-raised hover:text-text",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {intro.hidden && <AlertsIntroButton onClick={intro.show} />}
        </div>
        {!intro.hidden && <AlertsIntro current="actions" onDismiss={intro.hide} />}

        <Tabs value={tab}>
          <TabsContent value="trigger-actions">
            <ActionsPanel
              eventsource={0}
              title="Trigger Actions"
              description="Actions triggered by item threshold violations and trigger state changes."
              showToast={showToast}
            />
          </TabsContent>
          <TabsContent value="service-actions">
            <ActionsPanel
              eventsource={4}
              title="Service Actions"
              description="Actions triggered by business service status changes."
              showToast={showToast}
            />
          </TabsContent>
          <TabsContent value="discovery-actions">
            <ActionsPanel
              eventsource={1}
              title="Discovery Actions"
              description="Actions triggered when hosts or services are automatically discovered."
              showToast={showToast}
            />
          </TabsContent>
          <TabsContent value="autoregistration">
            <ActionsPanel
              eventsource={2}
              title="Autoregistration Actions"
              description="Actions triggered when new Zabbix agents register automatically."
              showToast={showToast}
            />
          </TabsContent>
          <TabsContent value="internal">
            <ActionsPanel
              eventsource={3}
              title="Internal Actions"
              description="Actions triggered by internal Zabbix events such as item or trigger state changes."
              showToast={showToast}
            />
          </TabsContent>
          <TabsContent value="media-types">
            <MediaTypesTab showToast={showToast} />
          </TabsContent>
          <TabsContent value="scripts">
            <ScriptsTab showToast={showToast} />
          </TabsContent>
          <TabsContent value="notification-history">
            <NotificationHistoryTab />
          </TabsContent>
        </Tabs>
      </div>

      <Toast state={toast} onClose={() => setToast((t) => ({ ...t, open: false }))} />
    </div>
  );
};

export const AlertsManagement = () => (
  <Suspense fallback={null}>
    <AlertsManagementInner />
  </Suspense>
);
