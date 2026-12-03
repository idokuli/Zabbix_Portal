"use client";
import { Loader2, Plus, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TabHeader } from "../../app/components/TabHeader";

export type TemplateGroup = { groupid: string; name: string; template_count: number };
export type HostGroup = { groupid: string; name: string; host_count: number };
export type DcTemplate = {
  templateid: string;
  name: string;
  description: string;
  groups: Array<{ groupid: string; name: string }>;
  linked_templates: Array<{ templateid: string; name: string }>;
  /** Hosts the template is linked to directly. */
  host_count?: number;
};
export type Maintenance = {
  maintenanceid: string;
  name: string;
  maintenance_type: string;
  active_since: number;
  active_till: number;
  description: string;
  hosts: Array<{ hostid: string; name: string }>;
  groups: Array<{ groupid: string; name: string }>;
  /** true when Zabbix repeats it on a schedule, so the date range alone can't say if it is active */
  recurring?: boolean;
};
export type Correlation = {
  correlationid: string;
  name: string;
  description: string;
  status: string;
  condition_count: number;
  operation_count: number;
  evaltype?: string;
  conditions?: Array<{ type: string; operator: string; tag?: string; value?: string }>;
};
export type DiscoveryRule = {
  druleid: string;
  name: string;
  iprange: string;
  delay: string;
  status: string;
  nextcheck: number;
  check_count: number;
};

export { fmtTs } from "../../app/utils";

export const StatusChip = ({
  status,
  on = "0",
  labels = ["Enabled", "Disabled"],
}: {
  status: string;
  on?: string;
  labels?: string[];
}) => (
  <Badge variant={status === on ? "success" : "neutral"}>
    {status === on ? labels[0] : labels[1]}
  </Badge>
);

export { ConfirmDelete } from "../../app/components/ConfirmDelete";

export const MembersDialog = <T extends { name: string }>({
  open,
  title,
  items,
  loading,
  onClose,
  renderSecondary,
}: {
  open: boolean;
  title: string;
  items: T[];
  loading: boolean;
  onClose: () => void;
  renderSecondary?: (item: T) => string;
}) => (
  <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      {loading && (
        <div className="flex justify-center py-4">
          <Loader2 className="size-5 animate-spin text-text-faint" />
        </div>
      )}
      {!loading && items.length === 0 && (
        <p className="py-2 text-sm text-text-muted">No items found.</p>
      )}
      <ul className="ov-scrollbar max-h-[320px] overflow-y-auto">
        {items.map((item, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: display-only list, no stable id
          <li key={i} className="py-1.5">
            <p className="text-sm text-text">{item.name}</p>
            {renderSecondary && <p className="text-xs text-text-muted">{renderSecondary(item)}</p>}
          </li>
        ))}
      </ul>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

export const SectionHeader = ({
  title,
  description,
  count,
  loading,
  onRefresh,
  onAdd,
  addLabel = "Add",
}: {
  title: string;
  description: string;
  count: number;
  loading: boolean;
  onRefresh: () => void;
  onAdd: () => void;
  addLabel?: string;
}) => (
  <TabHeader
    title={title}
    description={description}
    count={count}
    loading={loading}
    actions={
      <>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Refresh"
              onClick={onRefresh}
              disabled={loading}
              className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
            >
              <RefreshCw className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Refresh</TooltipContent>
        </Tooltip>
        <Button size="sm" onClick={onAdd}>
          <Plus className="size-4" />
          {addLabel}
        </Button>
      </>
    }
  />
);
