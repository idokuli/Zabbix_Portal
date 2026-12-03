"use client";

import { ArrowDown, ArrowUp, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { type MyTeam, teamsApi } from "../../app/api/teams";

type GroupOrderDialogProps = {
  open: boolean;
  onClose: () => void;
  showToast: (msg: string, sev: "success" | "error") => void;
};

export const GroupOrderDialog = ({ open, onClose, showToast }: GroupOrderDialogProps) => {
  const [teams, setTeams] = useState<MyTeam[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only re-fetch when the dialog opens, not on every showToast identity change
  useEffect(() => {
    if (!open) {
      return;
    }
    setLoading(true);
    teamsApi
      .getMyTeams()
      .then((r) => setTeams(r.teams))
      .catch((e) => showToast(e instanceof Error ? e.message : String(e), "error"))
      .finally(() => setLoading(false));
  }, [open]);

  const persistOrder = async (next: MyTeam[]) => {
    setSaving(true);
    try {
      await Promise.all(
        next.map((t, i) =>
          i === t.display_order ? Promise.resolve() : teamsApi.setTeamDisplayOrder(t.id, i),
        ),
      );
      setTeams(next.map((t, i) => ({ ...t, display_order: i })));
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= teams.length || saving) {
      return;
    }
    const next = [...teams];
    [next[index], next[target]] = [next[target], next[index]];
    void persistOrder(next);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xs">
        <DialogHeader>
          <DialogTitle>Group Order</DialogTitle>
        </DialogHeader>
        <p className="mb-2 text-sm text-text-muted">
          Controls the order your teams' host groups appear in the "Filter by group" pickers
          (Problems, Hosts). Only matters if you belong to more than one team.
        </p>
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="size-6 animate-spin text-text-faint" />
          </div>
        ) : teams.length === 0 ? (
          <p className="text-sm text-text-faint">You're not a member of any team.</p>
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-md)] border border-border">
            {teams.map((t, i) => (
              <div
                key={t.id}
                className="flex items-center justify-between border-b border-border px-3 py-2 last:border-0"
              >
                <p className="text-sm font-medium text-text">{t.name}</p>
                <div className="flex gap-0.5">
                  <button
                    type="button"
                    aria-label={`Move ${t.name} up`}
                    disabled={i === 0 || saving}
                    onClick={() => move(i, -1)}
                    className="cursor-pointer rounded p-1 text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${t.name} down`}
                    disabled={i === teams.length - 1 || saving}
                    onClick={() => move(i, 1)}
                    className="cursor-pointer rounded p-1 text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
