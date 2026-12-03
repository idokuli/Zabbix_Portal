"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type DashboardPage, type DashboardPageKind, type DashboardScope } from "../app/api";
import { ConfirmDelete } from "../app/components/ConfirmDelete";

type DashboardPageManagerProps = {
  kind: DashboardPageKind;
  scope: DashboardScope;
  page: string;
  teamId?: number;
  onPageChange: (page: string, teamId?: number) => void;
};

// Multiple teams all have a default page literally named "dashboard"/"metrics",
// so the page key alone isn't a unique Select value once scope="all" lists every
// team's pages together — key/value it by team+page, independent of what's sent
// to the API (that's just `page` and `teamId`, passed up via onPageChange).
const pageOptionValue = (p: Pick<DashboardPage, "page" | "team_id">) =>
  `${p.team_id ?? ""}::${p.page}`;

export const DashboardPageManager = ({
  kind,
  scope,
  page,
  teamId,
  onPageChange,
}: DashboardPageManagerProps) => {
  const [pages, setPages] = useState<DashboardPage[]>([
    { page: kind, name: "Default", is_default: true },
  ]);
  const [dialog, setDialog] = useState<"new" | "rename" | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: onPageChange re-selects a valid page when the fetched list no longer contains the current one (e.g. switching to/from "all" scope)
  useEffect(() => {
    api
      .listDashboardPages(scope, kind)
      .then((res) => {
        setPages(res.pages);
        const stillValid = res.pages.some(
          (p) => p.page === page && (p.team_id ?? undefined) === teamId,
        );
        if (res.pages.length > 0 && !stillValid) {
          onPageChange(res.pages[0].page, res.pages[0].team_id);
        }
      })
      .catch(() => {});
  }, [scope, kind]);

  const current = pages.find((p) => p.page === page && (p.team_id ?? undefined) === teamId);
  const readOnly = scope === "all";

  const closeDialog = () => setDialog(null);

  const submitDialog = async () => {
    if (scope === "all") {
      return;
    }
    const name = nameInput.trim();
    if (!name) {
      return;
    }
    setSaving(true);
    try {
      if (dialog === "new") {
        const created = await api.createDashboardPage(scope, kind, name);
        setPages((prev) => [...prev, created]);
        onPageChange(created.page, created.team_id);
      } else if (dialog === "rename" && current && !current.is_default) {
        await api.renameDashboardPage(scope, kind, current.page, name);
        setPages((prev) => prev.map((p) => (p.page === current.page ? { ...p, name } : p)));
      }
      closeDialog();
    } catch {
      // silently fail — user can retry
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (scope === "all" || !current || current.is_default) {
      return;
    }
    try {
      await api.deleteDashboardPage(scope, kind, current.page);
      setPages((prev) => prev.filter((p) => p.page !== current.page));
      onPageChange(kind);
    } catch {
      // silently fail — user can retry
    } finally {
      setConfirmDeleteOpen(false);
    }
  };

  const readOnlyTip = "Read-only across teams";
  return (
    <>
      <Select
        value={pageOptionValue({ page, team_id: teamId })}
        onValueChange={(v) => {
          const found = pages.find((p) => pageOptionValue(p) === v);
          if (found) {
            onPageChange(found.page, found.team_id);
          }
        }}
      >
        <SelectTrigger aria-label="Dashboard page" className="h-8 max-w-[170px] text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {pages.map((p) => (
            <SelectItem key={pageOptionValue(p)} value={pageOptionValue(p)}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {[
        {
          label: "New dashboard",
          icon: <Plus className="size-[18px]" />,
          disabled: readOnly,
          onClick: () => {
            setNameInput("");
            setDialog("new");
          },
        },
        {
          label: "Rename dashboard",
          icon: <Pencil className="size-4" />,
          disabled: readOnly || !current || current.is_default,
          onClick: () => {
            setNameInput(current?.name ?? "");
            setDialog("rename");
          },
        },
        {
          label: "Delete dashboard",
          icon: <Trash2 className="size-4" />,
          disabled: readOnly || !current || current.is_default,
          onClick: () => setConfirmDeleteOpen(true),
        },
      ].map((b) => (
        <Tooltip key={b.label}>
          <TooltipTrigger asChild>
            <span>
              <button
                type="button"
                aria-label={b.label}
                disabled={b.disabled}
                onClick={b.onClick}
                className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:cursor-default disabled:opacity-40"
              >
                {b.icon}
              </button>
            </span>
          </TooltipTrigger>
          <TooltipContent>{readOnly ? readOnlyTip : b.label}</TooltipContent>
        </Tooltip>
      ))}

      <Dialog open={dialog !== null} onOpenChange={(v) => !v && closeDialog()}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>{dialog === "new" ? "New dashboard" : "Rename dashboard"}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            aria-label="Name"
            placeholder="Name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                submitDialog();
              }
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button onClick={submitDialog} disabled={!nameInput.trim() || saving}>
              {dialog === "new" ? "Create" : "Rename"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={confirmDeleteOpen}
        name={current?.name ?? ""}
        onConfirm={() => void handleDelete()}
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
};
