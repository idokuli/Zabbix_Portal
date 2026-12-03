"use client";
import { Loader2 } from "lucide-react";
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
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Host } from "../../app/api";

type EditForm = {
  name: string;
  ip: string;
  proxyid: string;
  status: string;
  group_ids: string[];
};

export const EditHostDialog = ({
  editHost,
  onClose,
  editForm,
  setEditForm,
  proxies,
  hostGroups,
  editSaving,
  onSave,
}: {
  editHost: Host | null;
  onClose: () => void;
  editForm: EditForm;
  setEditForm: React.Dispatch<React.SetStateAction<EditForm>>;
  proxies: Array<{ proxyid: string; name: string }>;
  hostGroups: Array<{ groupid: string; name: string }>;
  editSaving: boolean;
  onSave: () => void;
}) => (
  <Dialog open={!!editHost} onOpenChange={(v) => !v && onClose()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Edit host — {editHost?.host}</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label>Display name</Label>
          <Input
            value={editForm.name}
            onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
          />
          <p className="text-xs text-text-faint">
            Shown in Zabbix UI. Leave matching hostname to keep it simple.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>IP address</Label>
          <Input
            value={editForm.ip}
            onChange={(e) => setEditForm((f) => ({ ...f, ip: e.target.value }))}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Proxy</Label>
          <Select
            value={editForm.proxyid || "__none__"}
            onValueChange={(v) =>
              setEditForm((f) => ({ ...f, proxyid: v === "__none__" ? "" : v }))
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">No proxy — direct monitoring</SelectItem>
              {proxies.map((p) => (
                <SelectItem key={p.proxyid} value={p.proxyid}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Status</Label>
          <Select
            value={editForm.status}
            onValueChange={(v) => setEditForm((f) => ({ ...f, status: v }))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Enabled</SelectItem>
              <SelectItem value="1">Disabled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {hostGroups.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <Label>Host groups</Label>
            <MultiSelect
              value={editForm.group_ids}
              onChange={(v) => setEditForm((f) => ({ ...f, group_ids: v }))}
              options={hostGroups.map((g) => ({ value: g.groupid, label: g.name }))}
            />
          </div>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={editSaving}>
          Cancel
        </Button>
        <Button onClick={onSave} disabled={editSaving}>
          {editSaving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
