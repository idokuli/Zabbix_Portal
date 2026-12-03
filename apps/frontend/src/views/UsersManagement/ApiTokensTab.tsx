"use client";
import { Loader2, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { fmtTs } from "../../app/utils";
import { ConfirmDelete } from "./shared";

// ── API Tokens ────────────────────────────────────────────────────────

type ApiToken = {
  tokenid: string;
  name: string;
  userid: string;
  username: string;
  status: number;
  expires_at: number;
  created_at: number;
  lastaccess: number;
};

export const ApiTokensTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const tick = useRefreshTick();
  const [items, setItems] = useState<ApiToken[]>([]);
  // Zabbix accounts (not portal users): Zabbix needs its own user ID to attach the token to.
  const [users, setUsers] = useState<Array<{ userid: string; username: string; display: string }>>(
    [],
  );
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ApiToken | null>(null);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", userid: "", expires_at: "" });

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const [tr, ur] = await Promise.all([api.listApiTokens(), api.listZabbixUsers()]);
        setItems(tr.tokens);
        setUsers(ur.users);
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
      const payload: { name: string; userid: string; expires_at?: number } = {
        name: form.name,
        userid: form.userid,
      };
      if (form.expires_at) {
        payload.expires_at = Math.floor(new Date(form.expires_at).getTime() / 1000);
      }
      const r = await api.createApiToken(payload);
      if (r.token) {
        setNewToken(r.token);
      }
      showToast("API token created.", "success");
      setAddOpen(false);
      setForm({ name: "", userid: "", expires_at: "" });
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
      await api.deleteApiToken(deleteTarget.tokenid);
      showToast("Token deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const now = Math.floor(Date.now() / 1000);

  return (
    <>
      <TabHeader
        title="API Tokens"
        description="Generate and manage long-lived tokens for programmatic Zabbix API access."
        count={items.length}
        loading={loading}
        actions={
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Refresh"
                  onClick={() => void load()}
                  disabled={loading}
                  className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
                >
                  <RefreshCw className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Refresh</TooltipContent>
            </Tooltip>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              Add
            </Button>
          </>
        }
      />

      {newToken && (
        <div className="mb-3 rounded-[var(--radius-md)] border border-success/30 bg-success-soft px-3 py-2 text-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-success">
              Token created — copy it now, it won&apos;t be shown again:
            </p>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setNewToken(null)}
              className="cursor-pointer text-text-muted hover:text-text"
            >
              <X className="size-4" />
            </button>
          </div>
          <p className="mt-1 break-all rounded bg-surface-raised p-2 font-mono text-xs text-text">
            {newToken}
          </p>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead className="w-[120px]">User</TableHead>
            <TableHead className="w-[100px]">Status</TableHead>
            <TableHead className="w-[140px]">Expires</TableHead>
            <TableHead className="w-[140px]">Created</TableHead>
            <TableHead className="w-[140px]">Last access</TableHead>
            <TableHead className="w-[60px]">Delete</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={7} className="py-4 text-text-muted">
                No API tokens found.
              </TableCell>
            </TableRow>
          ) : (
            items.map((t) => {
              const expired = t.expires_at > 0 && t.expires_at < now;
              return (
                <TableRow key={t.tokenid} className={expired ? "opacity-60" : undefined}>
                  <TableCell>
                    <span className="font-medium">{t.name}</span>
                    {expired && (
                      <Badge variant="danger" className="ml-2">
                        Expired
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-text-muted">{t.username || t.userid}</TableCell>
                  <TableCell>
                    <Badge variant={t.status === 0 ? "success" : "neutral"}>
                      {t.status === 0 ? "Enabled" : "Disabled"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-text-muted">
                    {t.expires_at ? fmtTs(t.expires_at) : "Never"}
                  </TableCell>
                  <TableCell className="text-text-muted">{fmtTs(t.created_at)}</TableCell>
                  <TableCell className="text-text-muted">{fmtTs(t.lastaccess)}</TableCell>
                  <TableCell>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Delete ${t.name}`}
                          onClick={() => setDeleteTarget(t)}
                          className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                        >
                          <Trash2 className="size-[15px]" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Delete</TooltipContent>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create API token</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Token name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>User *</Label>
              <Select
                value={form.userid || undefined}
                onValueChange={(v) => setForm((f) => ({ ...f, userid: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a user…" />
                </SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.userid} value={u.userid}>
                      {u.display && u.display !== u.username
                        ? `${u.display} (${u.username})`
                        : u.username}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Expires (optional)</Label>
              <Input
                type="datetime-local"
                value={form.expires_at}
                onChange={(e) => setForm((f) => ({ ...f, expires_at: e.target.value }))}
              />
              <p className="text-xs text-text-muted">Leave blank for no expiry</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void onSave()}
              disabled={saving || !form.name.trim() || !form.userid}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description="Anything that uses this token stops working straight away, and a deleted token can't be brought back — you would have to create a new one and update every script that used the old one."
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
