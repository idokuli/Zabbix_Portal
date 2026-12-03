"use client";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Host } from "../../app/api";
import { api } from "../../app/api";
import { Field, MultiHostSelect, TextField } from "../Items/panels/shared";
import type { BulkResult } from "../Items/shared";
import { BulkResults } from "../Items/shared";

const PRIORITIES = [
  { value: 0, label: "Not classified" },
  { value: 1, label: "Information" },
  { value: 2, label: "Warning" },
  { value: 3, label: "Average" },
  { value: 4, label: "High" },
  { value: 5, label: "Disaster" },
];

const OPERATORS = [
  { value: ">", label: "> (greater than)" },
  { value: ">=", label: ">= (greater than or equal)" },
  { value: "<", label: "< (less than)" },
  { value: "<=", label: "<= (less than or equal)" },
  { value: "=", label: "= (equal)" },
  { value: "<>", label: "<> (not equal)" },
];

export const BulkTriggerDialog = ({
  open,
  onClose,
  hosts,
  showToast,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  hosts: Host[];
  showToast: (msg: string, sev: "success" | "error") => void;
  onSuccess: () => void;
}) => {
  const [selectedHosts, setSelectedHosts] = useState<Host[]>([]);
  const [triggerName, setTriggerName] = useState("");
  const [itemKey, setItemKey] = useState("");
  const [threshold, setThreshold] = useState("");
  const [operator, setOperator] = useState(">");
  const [priority, setPriority] = useState(2);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<BulkResult[]>([]);

  const isDisabled = saving || selectedHosts.length === 0 || !triggerName || !itemKey || !threshold;

  const handleClose = () => {
    setSelectedHosts([]);
    setTriggerName("");
    setItemKey("");
    setThreshold("");
    setOperator(">");
    setPriority(2);
    setResults([]);
    onClose();
  };

  const onSubmit = async () => {
    setSaving(true);
    setResults([]);
    try {
      const res = await api.bulkAddTriggers({
        hostnames: selectedHosts.map((h) => h.host),
        trigger_name: triggerName,
        item_key: itemKey,
        threshold: Number(threshold),
        operator,
        priority,
      });
      const mapped: BulkResult[] = res.results.map((r) => ({
        hostname: r.hostname,
        item_id: r.trigger_id,
        error: r.error,
      }));
      setResults(mapped);
      const hasErrors = mapped.some((r) => r.error);
      showToast(res.message, hasErrors ? "error" : "success");
      if (!hasErrors) {
        onSuccess();
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bulk add trigger</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <MultiHostSelect
            label="Hosts *"
            value={selectedHosts}
            onChange={setSelectedHosts}
            hosts={hosts}
            hostsLoading={false}
          />
          <TextField
            label="Trigger name *"
            value={triggerName}
            onChange={setTriggerName}
            placeholder="e.g. High CPU on {HOST.HOST}"
            hint="Use {HOST.HOST} as a placeholder for the host name"
          />
          <TextField
            label="Item key *"
            value={itemKey}
            onChange={setItemKey}
            placeholder="e.g. system.cpu.util[,user]"
            hint="Must exist on every selected host"
          />
          <div className="flex flex-col gap-4 sm:flex-row">
            <Field label="Operator" className="flex min-w-0 flex-1 flex-col gap-1.5">
              {(id) => (
                <Select value={operator} onValueChange={setOperator}>
                  <SelectTrigger id={id}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPERATORS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <TextField
              label="Threshold *"
              value={threshold}
              onChange={setThreshold}
              placeholder="e.g. 90"
              className="flex min-w-0 flex-1 flex-col gap-1.5"
            />
          </div>
          <Field label="Severity" className="flex flex-col gap-1.5">
            {(id) => (
              <Select value={String(priority)} onValueChange={(v) => setPriority(Number(v))}>
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p.value} value={String(p.value)}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
          <p className="text-xs text-text-muted">
            Creates the trigger expression:{" "}
            <code className="font-mono text-text">
              {`last(/${"{HOST.HOST}"}/${itemKey || "item.key"})`} {operator} {threshold || "N"}
            </code>{" "}
            on each selected host.
          </p>
          {results.length > 0 && <BulkResults results={results} label="Bulk trigger add" />}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Close
          </Button>
          <Button onClick={onSubmit} disabled={isDisabled}>
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Adding…
              </>
            ) : (
              "Add to all hosts"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
