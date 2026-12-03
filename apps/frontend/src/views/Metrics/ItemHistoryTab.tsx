"use client";

import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

import { LineChart, Plus, Save } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api, type DashboardScope, type MetricWidgetConfig } from "../../app/api";
import { AutoWidthGridLayout } from "../../app/components/AutoWidthGridLayout";
import { LayoutScopeSelect } from "../../app/components/LayoutScopeSelect";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { DashboardPageManager } from "../../components/DashboardPageManager";
import { AddMetricDialog, type ItemDef, MetricWidgetCard } from "./shared";

// ── Item Graphs tab (widget grid) ────────────────────────────────────

export const ItemHistoryTab = () => {
  const tick = useRefreshTick();
  const [widgets, setWidgets] = useState<MetricWidgetConfig[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [saveScope, setSaveScope] = useState<DashboardScope>("user");
  const [page, setPage] = useState("metrics");
  const [allTeamId, setAllTeamId] = useState<number | undefined>(undefined);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [confirmMsg, setConfirmMsg] = useState("");
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);

  const confirmIf = (dirty: boolean, msg: string, action: () => void) => {
    if (!dirty) {
      action();
      return;
    }
    setConfirmMsg(msg);
    setConfirmAction(() => action);
  };
  const [allAlertEvents, setAllAlertEvents] = useState<import("../../app/api").AlertEvent[]>([]);

  const fetchEvents = useCallback(() => {
    api
      .getAlertEvents(500)
      .then((r) => setAllAlertEvents(r.events))
      .catch(() => {});
  }, []);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void fetchEvents();
    }
  }, [tick]);

  useEffect(() => {
    api
      .getMetricLayout("user")
      .then((res) => {
        const userWidgets = res.widgets ?? [];
        if (userWidgets.length > 0) {
          setWidgets(userWidgets);
          setSaveScope("user");
          return;
        }
        // No personal layout — fall back to team layout
        return api.getMetricLayout("team").then((teamRes) => {
          const teamWidgets = teamRes.widgets ?? [];
          setWidgets(teamWidgets);
          setSaveScope(teamWidgets.length > 0 ? "team" : "user");
        });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const handleLayoutChange = useCallback(
    // v2 hands back a readonly Layout; these handlers only read from it.
    (layout: readonly { i: string; x: number; y: number; w: number; h: number }[]) => {
      setWidgets((prev) => {
        const next = prev.map((w) => {
          const l = layout.find((item) => item.i === w.i);
          return l ? { ...w, x: l.x, y: l.y, w: l.w, h: l.h } : w;
        });
        const moved = next.some((w, i) => {
          const o = prev[i];
          return o && (w.x !== o.x || w.y !== o.y || w.w !== o.w || w.h !== o.h);
        });
        if (moved) {
          setIsDirty(true);
        }
        return next;
      });
    },
    [],
  );

  const addWidget = useCallback((hostname: string, item: ItemDef) => {
    setWidgets((prev) => {
      const col = prev.length % 2 === 0 ? 0 : 6;
      const row = Math.floor(prev.length / 2) * 4;
      const widget: MetricWidgetConfig = {
        i: `${item.itemid}-${Date.now()}`,
        hostname,
        itemid: item.itemid,
        itemName: item.name,
        units: "",
        periodIdx: 5,
        x: col,
        y: row,
        w: 6,
        h: 4,
      };
      return [...prev, widget];
    });
    setIsDirty(true);
  }, []);

  const removeWidget = useCallback((id: string) => {
    setWidgets((prev) => prev.filter((w) => w.i !== id));
    setIsDirty(true);
  }, []);

  const updateWidget = useCallback((id: string, updates: Partial<MetricWidgetConfig>) => {
    setWidgets((prev) => prev.map((w) => (w.i === id ? { ...w, ...updates } : w)));
    setIsDirty(true);
  }, []);

  const saveLayout = useCallback(async () => {
    if (saveScope === "all") {
      return;
    }
    setSaving(true);
    try {
      await api.saveMetricLayout(saveScope, widgets, page);
      setIsDirty(false);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Failed to save layout");
    } finally {
      setSaving(false);
    }
  }, [saveScope, widgets, page]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: confirmIf is a stable inline helper, not a dep
  const handlePageChange = useCallback(
    (newPage: string, teamId?: number) => {
      confirmIf(isDirty, "You have unsaved changes. Switch page and discard them?", () => {
        setPage(newPage);
        setAllTeamId(teamId);
        api
          .getMetricLayout(saveScope, newPage, teamId)
          .then((res) => {
            setWidgets(res.widgets ?? []);
            setIsDirty(false);
          })
          .catch(() => {});
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [saveScope, isDirty],
  );

  const layout = widgets.map((w) => ({
    i: w.i,
    x: w.x,
    y: w.y,
    w: w.w,
    h: w.h,
    minW: 4,
    minH: 3,
  }));

  const existingIds = widgets.map((w) => w.itemid);
  const isAllScope = saveScope === "all";

  if (!loaded) {
    return (
      <div className="grid grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
            key={i}
            className="h-80 animate-pulse rounded-[var(--radius-lg)] bg-surface-raised"
          />
        ))}
      </div>
    );
  }

  const saveTip = isAllScope
    ? "Read-only across teams"
    : saving
      ? "Saving…"
      : isDirty
        ? "Save layout"
        : "Layout saved";

  return (
    <div>
      <TabHeader
        title="Item Graphs"
        description="Build a custom dashboard of live metric charts pinned from any monitored host."
        count={widgets.length}
      />
      <div className="mb-4 flex flex-wrap items-center justify-end gap-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAddOpen(true)}
                disabled={isAllScope}
              >
                <Plus className="size-4" />
                Add metric
              </Button>
            </span>
          </TooltipTrigger>
          {isAllScope && <TooltipContent>Read-only across teams</TooltipContent>}
        </Tooltip>

        <span className="h-5 w-px bg-border" />

        <DashboardPageManager
          kind="metrics"
          scope={saveScope}
          page={page}
          teamId={allTeamId}
          onPageChange={handlePageChange}
        />

        <span className="h-5 w-px bg-border" />

        <span className="whitespace-nowrap text-xs text-text-muted">Layout:</span>
        <LayoutScopeSelect
          scope={saveScope}
          onChange={(newScope) => {
            confirmIf(isDirty, "You have unsaved changes. Switch layout and discard them?", () => {
              const wasAllScope = saveScope === "all";
              setSaveScope(newScope);
              if (newScope === "all" || wasAllScope) {
                // `page`/`allTeamId` aren't valid for the new scope yet —
                // DashboardPageManager's page-list effect (keyed on scope) will
                // pick a valid page and call onPageChange, which fetches the
                // right layout.
                return;
              }
              api
                .getMetricLayout(newScope, page)
                .then((res) => {
                  setWidgets(res.widgets ?? []);
                  setIsDirty(false);
                })
                .catch(() => {});
            });
          }}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <button
                type="button"
                aria-label={saveTip}
                onClick={saveLayout}
                disabled={!isDirty || saving || isAllScope}
                className={cn(
                  "cursor-pointer rounded p-1.5 disabled:cursor-default disabled:opacity-40",
                  isDirty ? "text-warning hover:bg-warning-soft" : "text-text-muted",
                )}
              >
                <Save className="size-[18px]" />
              </button>
            </span>
          </TooltipTrigger>
          <TooltipContent>{saveTip}</TooltipContent>
        </Tooltip>
      </div>

      {widgets.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-border-strong py-16">
          <LineChart className="size-10 text-text-faint" />
          <p className="text-sm text-text-muted">No metric widgets added yet</p>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="size-4" />
            Add your first metric
          </Button>
        </div>
      ) : (
        <AutoWidthGridLayout
          layout={layout}
          gridConfig={{ cols: 12, rowHeight: 80 }}
          dragConfig={{ enabled: !isAllScope, handle: ".drag-handle" }}
          resizeConfig={{ enabled: !isAllScope }}
          onLayoutChange={handleLayoutChange}
          style={{ minHeight: 200 }}
        >
          {widgets.map((w) => (
            <div key={w.i}>
              <MetricWidgetCard
                widget={w}
                onRemove={() => !isAllScope && removeWidget(w.i)}
                onUpdate={(updates) => !isAllScope && updateWidget(w.i, updates)}
                alertEvents={allAlertEvents.filter((e) => e.item_id === w.itemid)}
              />
            </div>
          ))}
        </AutoWidthGridLayout>
      )}

      <AddMetricDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={addWidget}
        existingIds={existingIds}
      />
      <Toast
        state={{ open: !!saveError, message: saveError, severity: "error" }}
        onClose={() => setSaveError("")}
      />
      <Dialog open={!!confirmAction} onOpenChange={(v) => !v && setConfirmAction(null)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Unsaved changes</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-text-muted">{confirmMsg}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                confirmAction?.();
                setConfirmAction(null);
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
