"use client";
import { Loader2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "../../app/api";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { ConfirmDelete, type DiscoveryRule, fmtTs, SectionHeader, StatusChip } from "./shared";

const CHECK_TYPE_OPTIONS = [
  "icmp",
  "ssh",
  "http",
  "https",
  "ftp",
  "smtp",
  "snmp",
  "telnet",
  "tcp",
  "zabbix",
  "ldap",
];

export const DiscoveryTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [rules, setRules] = useState<DiscoveryRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DiscoveryRule | null>(null);
  const [form, setForm] = useState({
    name: "",
    iprange: "",
    delay: "1h",
    check_types: ["icmp"] as string[],
    ports: "",
  });
  const tick = useRefreshTick();

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listDiscoveryRules();
        setRules(r.rules);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  const onSave = async () => {
    setSaving(true);
    try {
      await api.createDiscoveryRule(form);
      showToast("Discovery rule created.", "success");
      setAddOpen(false);
      setForm({ name: "", iprange: "", delay: "1h", check_types: ["icmp"], ports: "" });
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await api.deleteDiscoveryRule(deleteTarget.druleid);
      showToast("Discovery rule deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <SectionHeader
        title="Discovery Rules"
        description="Configure network discovery rules to automatically detect and add hosts."
        count={rules.length}
        loading={loading}
        onRefresh={load}
        onAdd={() => {
          setForm({ name: "", iprange: "", delay: "1h", check_types: ["icmp"], ports: "" });
          setAddOpen(true);
        }}
        addLabel="Add rule"
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>IP range</TableHead>
            <TableHead>Interval</TableHead>
            <TableHead>Checks</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Next run</TableHead>
            <TableHead className="w-[60px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rules.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={7} className="py-4 text-text-muted">
                No discovery rules found.
              </TableCell>
            </TableRow>
          ) : (
            rules.map((r) => (
              <TableRow key={r.druleid}>
                <TableCell className="font-medium">{r.name}</TableCell>
                <TableCell className="font-mono text-xs">{r.iprange}</TableCell>
                <TableCell>{r.delay}</TableCell>
                <TableCell className="text-text-muted">{r.check_count}</TableCell>
                <TableCell>
                  <StatusChip status={r.status} labels={["Active", "Disabled"]} />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {r.nextcheck ? fmtTs(r.nextcheck) : "—"}
                </TableCell>
                <TableCell>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Delete ${r.name}`}
                        onClick={() => setDeleteTarget(r)}
                        className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="size-[15px]" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Delete</TooltipContent>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create discovery rule</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Rule name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>IP range *</Label>
              <Input
                value={form.iprange}
                onChange={(e) => setForm((f) => ({ ...f, iprange: e.target.value }))}
                placeholder="e.g. 192.168.1.1-254"
              />
              <p className="text-xs text-text-muted">
                Supports ranges (1-254), CIDR (192.168.1.0/24), or single IPs
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Interval</Label>
              <Input
                value={form.delay}
                onChange={(e) => setForm((f) => ({ ...f, delay: e.target.value }))}
                placeholder="e.g. 1h, 30m"
              />
              <p className="text-xs text-text-muted">How often to run the discovery scan</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Check types *</Label>
              <MultiSelect
                options={CHECK_TYPE_OPTIONS.map((ct) => ({ value: ct, label: ct.toUpperCase() }))}
                value={form.check_types}
                onChange={(next) => setForm((f) => ({ ...f, check_types: next }))}
                placeholder="Select check types…"
              />
            </div>
            {form.check_types.some((ct) => ct !== "icmp") && (
              <div className="flex flex-col gap-1.5">
                <Label>Ports</Label>
                <Input
                  value={form.ports}
                  onChange={(e) => setForm((f) => ({ ...f, ports: e.target.value }))}
                  placeholder="e.g. 22,80,443"
                />
                <p className="text-xs text-text-muted">Comma-separated ports for non-ICMP checks</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void onSave()}
              disabled={
                saving || !form.name.trim() || !form.iprange.trim() || form.check_types.length === 0
              }
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description={
          deleteTarget
            ? `This action cannot be undone. It stops scanning ${deleteTarget.iprange}; hosts it already added stay in Zabbix.`
            : undefined
        }
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
