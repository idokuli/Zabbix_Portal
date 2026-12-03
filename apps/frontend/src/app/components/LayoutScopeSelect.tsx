"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DashboardScope } from "../api";
import { useCanViewAllTeams } from "../context/AuthContext";

type LayoutScopeSelectProps = {
  scope: DashboardScope;
  onChange: (scope: DashboardScope) => void;
};

export const LayoutScopeSelect = ({ scope, onChange }: LayoutScopeSelectProps) => {
  const canViewAllTeams = useCanViewAllTeams();
  return (
    <Select value={scope} onValueChange={(v) => onChange(v as DashboardScope)}>
      <SelectTrigger aria-label="Layout scope" className="h-8 w-[110px] text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="user">Mine</SelectItem>
        <SelectItem value="team">Team</SelectItem>
        {canViewAllTeams && <SelectItem value="all">All teams</SelectItem>}
      </SelectContent>
    </Select>
  );
};
