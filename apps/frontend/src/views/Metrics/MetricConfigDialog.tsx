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
import { api, type Host, type MetricWidgetConfig } from "../../app/api";
import { PRESET_COLORS } from "./shared";

export const MetricConfigDialog = ({
  open,
  widget,
  onClose,
  onSave,
}: {
  open: boolean;
  widget: MetricWidgetConfig;
  onClose: () => void;
  onSave: (updates: Partial<MetricWidgetConfig>) => void;
}) => {
  const [title, setTitle] = useState(widget.customTitle ?? "");
  const [lineColor, setLineColor] = useState(widget.lineColor ?? "");

  const [hosts, setHosts] = useState<Host[]>([]);
  const [newHostname, setNewHostname] = useState("");
  const [newItems, setNewItems] = useState<{ itemid: string; name: string; key_: string }[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [newItemId, setNewItemId] = useState("");

  useEffect(() => {
    if (open) {
      setTitle(widget.customTitle ?? "");
      setLineColor(widget.lineColor ?? "");
      setNewHostname("");
      setNewItems([]);
      setNewItemId("");
      api
        .listHosts()
        .then((r) => setHosts(r.hosts))
        .catch(() => {});
    }
  }, [open, widget.customTitle, widget.lineColor]);

  useEffect(() => {
    if (!newHostname) {
      setNewItems([]);
      setNewItemId("");
      return;
    }
    setItemsLoading(true);
    setNewItemId("");
    api
      .listItems(newHostname)
      .then((r) => setNewItems(r.items.filter((i) => i.value_type === "0" || i.value_type === "3")))
      .catch(() => setNewItems([]))
      .finally(() => setItemsLoading(false));
  }, [newHostname]);

  const handleSave = () => {
    const updates: Partial<MetricWidgetConfig> = {
      customTitle: title.trim() || undefined,
      lineColor: lineColor || undefined,
    };
    if (newItemId && newHostname) {
      const item = newItems.find((i) => i.itemid === newItemId);
      if (item) {
        updates.itemid = item.itemid;
        updates.itemName = item.name;
        updates.hostname = newHostname;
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
          <DialogTitle>Configure metric</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex gap-6">
            <div>
              <p className="text-xs text-text-muted">Host</p>
              <p className="text-sm font-medium text-text">{widget.hostname}</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-text-muted">Item</p>
              <p className="truncate text-sm font-medium text-text">
                {widget.customTitle ?? widget.itemName}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Custom title</Label>
            <Input
              placeholder={widget.itemName}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <p className="text-xs text-text-muted">Leave blank to use the item name</p>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Line colour</Label>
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
            <p className="text-sm font-semibold text-text">Change host or item</p>
            <div className="flex flex-col gap-1.5">
              <Label>Host</Label>
              <Select value={newHostname || undefined} onValueChange={setNewHostname}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a host…" />
                </SelectTrigger>
                <SelectContent>
                  {hosts.map((h) => (
                    <SelectItem key={h.hostid} value={h.host}>
                      {h.host}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {newHostname && (
              <div className="flex flex-col gap-1.5">
                <Label>Item</Label>
                <Select
                  value={newItemId || undefined}
                  onValueChange={setNewItemId}
                  disabled={itemsLoading}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        itemsLoading
                          ? "Loading…"
                          : newItems.length === 0
                            ? "No numeric items on this host"
                            : "Select an item…"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {newItems.map((i) => (
                      <SelectItem key={i.itemid} value={i.itemid}>
                        {i.name}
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
