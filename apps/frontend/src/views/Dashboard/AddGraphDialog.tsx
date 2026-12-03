"use client";
import { LineChart, Search } from "lucide-react";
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
import { api, type DashboardGraph, type Host, type Team } from "../../app/api";

export const AddGraphDialog = ({
  open,
  onClose,
  onAdd,
  existingIds,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (graph: DashboardGraph) => void;
  existingIds: string[];
}) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [filterTeamId, setFilterTeamId] = useState<number | "">("");
  const [selectedHostId, setSelectedHostId] = useState("");
  const [graphSearch, setGraphSearch] = useState("");
  const [graphs, setGraphs] = useState<DashboardGraph[]>([]);
  const [loadingGraphs, setLoadingGraphs] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setFilterTeamId("");
    setSelectedHostId("");
    setGraphSearch("");
    setGraphs([]);
    Promise.all([api.listHosts(), api.getTeamsOverview()]).then(([hostsRes, teamsRes]) => {
      setHosts(hostsRes.hosts);
      setTeams(teamsRes.teams);
    });
  }, [open]);

  // Filter host list by selected team
  const teamHostnames =
    filterTeamId !== "" ? (teams.find((t) => t.id === filterTeamId)?.hosts ?? []) : null;
  const visibleHosts = teamHostnames ? hosts.filter((h) => teamHostnames.includes(h.host)) : hosts;

  // Load graphs when host changes
  useEffect(() => {
    if (!selectedHostId) {
      setGraphs([]);
      return;
    }
    setLoadingGraphs(true);
    api
      .getDashboardGraphs(selectedHostId)
      .then((res) => setGraphs(res.graphs))
      .catch(() => setGraphs([]))
      .finally(() => setLoadingGraphs(false));
  }, [selectedHostId]);

  const filteredGraphs = graphs.filter((g) =>
    g.name.toLowerCase().includes(graphSearch.toLowerCase()),
  );

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add graph</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-text">1. Choose a host</p>
          <div className="flex flex-col gap-1.5">
            <Label>Filter by team</Label>
            <Select
              value={filterTeamId === "" ? "__all__" : String(filterTeamId)}
              onValueChange={(v) => {
                setFilterTeamId(v === "__all__" ? "" : Number(v));
                setSelectedHostId("");
                setGraphs([]);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All teams</SelectItem>
                {teams.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Host *</Label>
            <Select
              value={selectedHostId || undefined}
              onValueChange={(v) => {
                setSelectedHostId(v);
                setGraphSearch("");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a host…" />
              </SelectTrigger>
              <SelectContent>
                {visibleHosts.map((h) => (
                  <SelectItem key={h.hostid} value={h.hostid}>
                    {h.host}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedHostId ? (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <p className="text-sm font-semibold text-text">2. Choose a graph</p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-faint" />
              <Input
                placeholder="Search graphs…"
                value={graphSearch}
                onChange={(e) => setGraphSearch(e.target.value)}
                className="pl-8"
              />
            </div>
            {loadingGraphs ? (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
                  <div key={i} className="h-9 animate-pulse rounded bg-surface-raised" />
                ))}
              </div>
            ) : filteredGraphs.length === 0 ? (
              <p className="py-6 text-center text-sm text-text-muted">
                {graphSearch ? "No graphs match your search" : "No graphs found for this host"}
              </p>
            ) : (
              <ul className="ov-scrollbar max-h-[280px] overflow-y-auto rounded-[var(--radius-md)] border border-border">
                {filteredGraphs.map((g) => {
                  const added = existingIds.includes(g.graphid);
                  return (
                    <li
                      key={g.graphid}
                      className="flex items-center justify-between gap-3 border-b border-border px-3 py-2 last:border-0"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-sm text-text">
                        <LineChart className="size-4 shrink-0 text-text-faint" />
                        <span className="truncate">{g.name}</span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={added}
                        onClick={() => {
                          onAdd(g);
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
        ) : (
          <p className="border-t border-border pt-5 text-center text-sm text-text-muted">
            Choose a host to see its graphs.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
};
