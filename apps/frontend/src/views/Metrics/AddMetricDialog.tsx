"use client";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, type Host } from "../../app/api";
import type { ItemDef } from "./shared";

export const AddMetricDialog = ({
  open,
  onClose,
  onAdd,
  existingIds,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (hostname: string, item: ItemDef) => void;
  existingIds: string[];
}) => {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [selectedHost, setSelectedHost] = useState("");
  const [items, setItems] = useState<ItemDef[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemSearch, setItemSearch] = useState("");

  useEffect(() => {
    if (!open) {
      return;
    }
    api.listHosts().then((res) => setHosts(res.hosts));
    setSelectedHost("");
    setItems([]);
    setItemSearch("");
  }, [open]);

  useEffect(() => {
    if (!selectedHost) {
      return;
    }
    setItemsLoading(true);
    setItems([]);
    setItemSearch("");
    api
      .listItems(selectedHost)
      .then((res) => {
        const numeric = res.items.filter((i) => i.value_type === "0" || i.value_type === "3");
        setItems(numeric);
      })
      .catch(() => setItems([]))
      .finally(() => setItemsLoading(false));
  }, [selectedHost]);

  const filteredItems = items.filter(
    (i) =>
      i.name.toLowerCase().includes(itemSearch.toLowerCase()) ||
      i.key_.toLowerCase().includes(itemSearch.toLowerCase()),
  );

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add metric widget</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>Host</Label>
          <Select value={selectedHost || undefined} onValueChange={setSelectedHost}>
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
        {selectedHost ? (
          itemsLoading ? (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              {Array.from({ length: 4 }).map((_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
                <div key={i} className="h-10 animate-pulse rounded bg-surface-raised" />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3 border-t border-border pt-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-faint" />
                <Input
                  placeholder="Search items…"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  className="pl-8"
                />
              </div>
              {filteredItems.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">
                  {itemSearch ? "No items match your search" : "No numeric items on this host"}
                </p>
              ) : (
                <ul className="ov-scrollbar max-h-[320px] overflow-y-auto rounded-[var(--radius-md)] border border-border">
                  {filteredItems.map((item) => {
                    const added = existingIds.includes(item.itemid);
                    return (
                      <li
                        key={item.itemid}
                        className="flex items-center justify-between gap-3 border-b border-border px-3 py-2 last:border-0"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-text">{item.name}</span>
                          <span className="block truncate font-mono text-xs text-text-muted">
                            {item.key_}
                          </span>
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={added}
                          onClick={() => {
                            onAdd(selectedHost, item);
                            onClose();
                          }}
                        >
                          {added ? "Added" : "Add"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )
        ) : (
          <p className="border-t border-border pt-5 text-center text-sm text-text-muted">
            Select a host to see its items.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
};
