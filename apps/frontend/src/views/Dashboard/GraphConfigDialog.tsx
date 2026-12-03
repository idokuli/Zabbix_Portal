"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { api, type DashboardGraph, type Host, type WidgetConfig } from "../../app/api";

const PRESET_COLORS = [
  "#1BA7F5",
  "#00BFB3",
  "#F77B00",
  "#9170B8",
  "#E7664C",
  "#22C55E",
  "#F44336",
  "#FFC107",
  "#8B5CF6",
  "#D36086",
  "#54B399",
  "#D6BF57",
];

export const GraphConfigDialog = ({
  open,
  widget,
  onClose,
  onSave,
}: {
  open: boolean;
  widget: WidgetConfig;
  onClose: () => void;
  onSave: (updates: Partial<WidgetConfig>) => void;
}) => {
  const [title, setTitle] = useState(widget.customTitle ?? "");
  const [lineColor, setLineColor] = useState(widget.lineColor ?? "");

  // Host / graph swap
  const [hosts, setHosts] = useState<Host[]>([]);
  const [newHostId, setNewHostId] = useState("");
  const [newGraphs, setNewGraphs] = useState<DashboardGraph[]>([]);
  const [graphsLoading, setGraphsLoading] = useState(false);
  const [newGraphId, setNewGraphId] = useState("");

  useEffect(() => {
    if (open) {
      setTitle(widget.customTitle ?? "");
      setLineColor(widget.lineColor ?? "");
      setNewHostId(widget.hostId ?? "");
      setNewGraphs([]);
      setNewGraphId("");
      api
        .listHosts()
        .then((r) => setHosts(r.hosts))
        .catch(() => {});
    }
  }, [open, widget.customTitle, widget.lineColor, widget.hostId]);

  useEffect(() => {
    if (!newHostId) {
      setNewGraphs([]);
      setNewGraphId("");
      return;
    }
    setGraphsLoading(true);
    setNewGraphId("");
    api
      .getDashboardGraphs(newHostId)
      .then((r) => setNewGraphs(r.graphs))
      .catch(() => setNewGraphs([]))
      .finally(() => setGraphsLoading(false));
  }, [newHostId]);

  const handleSave = () => {
    const updates: Partial<WidgetConfig> = {
      customTitle: title.trim() || undefined,
      lineColor: lineColor || undefined,
    };
    if (newGraphId) {
      const g = newGraphs.find((g) => g.graphid === newGraphId);
      if (g) {
        updates.graphid = g.graphid;
        updates.graphName = g.name;
        const host = g.hosts[0];
        if (host) {
          updates.hostId = host.hostid;
          updates.hostName = host.host;
        }
        // Reset custom title when swapping to a new graph
        if (!title.trim()) {
          updates.customTitle = undefined;
        }
      }
    }
    onSave(updates);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Configure graph</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-xs text-text-muted">Current graph</p>
            <p className="text-sm font-medium text-text">
              {widget.customTitle ?? widget.graphName}
            </p>
            {widget.hostName && <p className="text-xs text-text-muted">Host: {widget.hostName}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Custom title</Label>
            <Input
              placeholder={widget.graphName}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <p className="text-xs text-text-muted">Leave blank to use the graph name</p>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Line colour (first series)</Label>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Use colour ${c}`}
                  aria-pressed={lineColor === c}
                  onClick={() => setLineColor(lineColor === c ? "" : c)}
                  className={cn(
                    "size-6 cursor-pointer rounded-full border-2 border-surface transition-transform hover:scale-110",
                    lineColor === c && "outline-2 outline-offset-1",
                  )}
                  style={{ backgroundColor: c, outlineColor: c }}
                />
              ))}
              {lineColor && (
                <button
                  type="button"
                  onClick={() => setLineColor("")}
                  className="cursor-pointer text-xs text-text-muted hover:text-text"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <p className="text-sm font-semibold text-text">Change host or graph</p>
            <div className="flex flex-col gap-1.5">
              <Label>Host</Label>
              <Select value={newHostId || undefined} onValueChange={setNewHostId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a host…" />
                </SelectTrigger>
                <SelectContent>
                  {hosts.map((h) => (
                    <SelectItem key={h.hostid} value={h.hostid}>
                      {h.host}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {newHostId && (
              <div className="flex flex-col gap-1.5">
                <Label>Graph</Label>
                <Select
                  value={newGraphId || undefined}
                  onValueChange={setNewGraphId}
                  disabled={graphsLoading}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        graphsLoading
                          ? "Loading…"
                          : newGraphs.length === 0
                            ? "No graphs found for this host"
                            : "Select a graph…"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {newGraphs.map((g) => (
                      <SelectItem key={g.graphid} value={g.graphid}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
