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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { explainTriggerExpression } from "../../app/zabbixKeyGlossary";
import { SEVERITY_CONFIG } from "./shared";

export const EditTriggerDialog = ({
  open,
  onClose,
  editName,
  setEditName,
  editEventName,
  setEditEventName,
  editSeverity,
  setEditSeverity,
  editEnabled,
  setEditEnabled,
  editExpression,
  setEditExpression,
  editComments,
  setEditComments,
  editSaving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  editName: string;
  setEditName: (v: string) => void;
  editEventName: string;
  setEditEventName: (v: string) => void;
  editSeverity: number;
  setEditSeverity: (v: number) => void;
  editEnabled: boolean;
  setEditEnabled: (v: boolean) => void;
  editExpression: string;
  setEditExpression: (v: string) => void;
  editComments: string;
  setEditComments: (v: string) => void;
  editSaving: boolean;
  onSave: () => void;
}) => {
  const expressionExplanation = explainTriggerExpression(editExpression);
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit trigger</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>Trigger name *</Label>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Event name</Label>
            <Input value={editEventName} onChange={(e) => setEditEventName(e.target.value)} />
            <p className="text-xs text-text-faint">Optional — shown in the Problems view</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Severity</Label>
            <div className="flex flex-wrap gap-1.5">
              {SEVERITY_CONFIG.map((s) => {
                const active = editSeverity === s.severity;
                return (
                  <button
                    key={s.severity}
                    type="button"
                    onClick={() => setEditSeverity(s.severity)}
                    className={cn(
                      "cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors",
                      active ? "text-white" : "bg-transparent",
                    )}
                    style={{
                      borderColor: s.color,
                      color: active ? "#fff" : s.color,
                      backgroundColor: active ? s.color : "transparent",
                    }}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Switch checked={editEnabled} onCheckedChange={setEditEnabled} />
            <Label>{editEnabled ? "Enabled" : "Disabled"}</Label>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Expression</Label>
            <Textarea
              value={editExpression}
              onChange={(e) => setEditExpression(e.target.value)}
              rows={2}
              className="font-mono text-xs"
            />
            <p className="text-xs text-text-faint">
              Edit with care — must be a valid Zabbix trigger expression.
            </p>
            {expressionExplanation && (
              <p className="rounded-[var(--radius-sm)] border border-info/30 bg-info-soft px-2.5 py-1.5 text-xs text-info">
                {expressionExplanation}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Description</Label>
            <Textarea
              value={editComments}
              onChange={(e) => setEditComments(e.target.value)}
              rows={2}
              placeholder="Optional notes about this trigger"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={editSaving || !editName.trim() || !editExpression.trim()}
            onClick={onSave}
          >
            {editSaving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
