"use client";

import { Activity, Pencil, RefreshCw, Star, Trash2, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DetailDrawer, DetailDrawerBody, DetailDrawerHeader } from "@/components/ui/detail-drawer";
import { Input } from "@/components/ui/input";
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
import { cn } from "@/lib/utils";
import type { Host } from "../../app/api";
import { formatDateTime } from "../../app/datetime";
import { explainItemKey } from "../../app/zabbixKeyGlossary";
import { DetailGrid } from "../Reports/shared";
import { ALL_HOSTS, type AllItem, isItemStale, timeAgo, valueTypes } from "./shared";

const COLSPAN = 9;

const StatusChips = ({ item }: { item: AllItem }) => (
  <div className="flex flex-col items-start gap-0.5">
    <Badge variant={item.status === "0" ? "success" : "neutral"}>
      {item.status === "0" ? "Enabled" : "Disabled"}
    </Badge>
    {item.state === "1" && <Badge variant="danger">Not Supported</Badge>}
    {item.state !== "1" && isItemStale(item) && (
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <Badge variant="danger">No data</Badge>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          {item.lastclock
            ? `Last data ${timeAgo(item.lastclock)} — host may be unreachable`
            : "Never collected — host may be unreachable"}
        </TooltipContent>
      </Tooltip>
    )}
  </div>
);

const LastValueCell = ({ item }: { item: AllItem }) => {
  const stale = isItemStale(item);
  const tip = stale
    ? "No recent data"
    : [item.lastvalue || "", item.lastclock ? `Last collected ${timeAgo(item.lastclock)}` : ""]
        .filter(Boolean)
        .join(" — ");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "block max-w-[220px] truncate font-mono text-xs",
            item.lastvalue && !stale ? "text-text" : "text-text-faint",
          )}
        >
          {stale ? "—" : item.lastvalue || "—"}
        </span>
      </TooltipTrigger>
      {tip && <TooltipContent>{tip}</TooltipContent>}
    </Tooltip>
  );
};

// The "view details" slide-out for a single item — same DetailDrawer shell
// used by Hosts and Problems, for layout consistency across the app.
const ItemDetailDrawer = ({ item, onClose }: { item: AllItem | null; onClose: () => void }) => {
  const keyExplanation = item ? explainItemKey(item.key_) : undefined;
  return (
    <DetailDrawer open={!!item} onOpenChange={(v) => !v && onClose()}>
      {item && (
        <>
          <DetailDrawerHeader
            icon={<Activity className="size-[18px] text-accent" />}
            title={item.name}
            badges={
              <Badge variant={item.status === "0" ? "success" : "neutral"} className="border-0">
                {item.status === "0" ? "Enabled" : "Disabled"}
              </Badge>
            }
            meta={<span className="font-mono text-xs text-text-muted">{item.hostname}</span>}
            onClose={onClose}
          />
          <DetailDrawerBody>
            <DetailGrid
              rows={[
                [
                  "Type",
                  valueTypes.find((vt) => vt.value === Number(item.value_type))?.label ??
                    `Type ${item.value_type}`,
                ],
                ["Interval", item.delay || "—"],
                ["Source", item.templateid === "0" ? "Custom item" : "From template"],
                ["Last value", item.lastvalue || "—"],
                ["Last collected", formatDateTime(item.lastclock, "Never")],
              ]}
            />
            <div className="rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 py-1.5">
              <p className="text-xs font-semibold text-text-muted">Key</p>
              <p className="mt-0.5 break-all font-mono text-[0.78rem] text-text">{item.key_}</p>
              {keyExplanation && (
                <p className="mt-1.5 border-t border-border pt-1.5 text-[0.78rem] text-text-muted">
                  {keyExplanation}
                </p>
              )}
            </div>
            {item.tags && item.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((t) => (
                  <Badge key={`${t.tag}:${t.value}`} variant="neutral">
                    {t.value ? `${t.tag}: ${t.value}` : t.tag}
                  </Badge>
                ))}
              </div>
            )}
            {item.error && (
              <div className="rounded-[var(--radius-sm)] border border-danger/30 bg-danger-soft px-2.5 py-1.5">
                <p className="text-xs font-semibold text-danger">Error</p>
                <p className="mt-0.5 break-all text-[0.78rem] text-danger">{item.error}</p>
              </div>
            )}
            {item.related_triggers && item.related_triggers.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-text-muted">
                  Related triggers ({item.related_triggers.length})
                </p>
                <div className="flex flex-col gap-1.5">
                  {item.related_triggers.map((t) => (
                    <div
                      key={t}
                      className="rounded-[var(--radius-sm)] border border-border bg-surface px-2.5 py-1.5 text-sm text-text"
                    >
                      {t}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </DetailDrawerBody>
        </>
      )}
    </DetailDrawer>
  );
};

type ItemRowProps = {
  item: AllItem;
  onOpenDrawer: (item: AllItem) => void;
  onEdit: (item: AllItem) => void;
  onDelete: (item: AllItem) => void;
  isFav: (id: string) => boolean;
  toggleFav: (id: string) => void;
};

const ItemRow = ({ item, onOpenDrawer, onEdit, onDelete, isFav, toggleFav }: ItemRowProps) => {
  const fav = isFav(item.itemid);
  const keyExplanation = explainItemKey(item.key_);
  return (
    <TableRow onClick={() => onOpenDrawer(item)} className="cursor-pointer">
      <TableCell className="w-9 p-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={fav ? "Remove from favourites" : "Add to favourites"}
              onClick={(e) => {
                e.stopPropagation();
                toggleFav(item.itemid);
              }}
              className={cn(
                "cursor-pointer rounded p-1",
                fav ? "text-warning" : "text-text-faint hover:text-text-muted",
              )}
            >
              <Star className={cn("size-3.5", fav && "fill-current")} />
            </button>
          </TooltipTrigger>
          <TooltipContent>{fav ? "Remove from favourites" : "Add to favourites"}</TooltipContent>
        </Tooltip>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          <span>{item.name}</span>
          {item.templateid === "0" && (
            <Badge variant="accent" className="text-[0.6rem]">
              custom
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap font-medium">{item.hostname}</TableCell>
      <TableCell>
        <StatusChips item={item} />
      </TableCell>
      <TableCell className="max-w-[220px]">
        <LastValueCell item={item} />
      </TableCell>
      <TableCell className="max-w-[220px]">
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="min-w-0">
              <span className="block truncate font-mono text-xs text-text-muted">{item.key_}</span>
              {keyExplanation && (
                <span className="block truncate text-[0.7rem] text-text-faint">
                  {keyExplanation}
                </span>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent>{keyExplanation ?? item.key_}</TooltipContent>
        </Tooltip>
      </TableCell>
      <TableCell className="whitespace-nowrap">{item.delay}</TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {(item.tags ?? []).map((t) => (
            <Badge key={`${t.tag}:${t.value}`} variant="neutral">
              {t.value ? `${t.tag}: ${t.value}` : t.tag}
            </Badge>
          ))}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Edit item"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(item);
                }}
                className="cursor-pointer rounded p-1.5 text-text-faint hover:text-text"
              >
                <Pencil className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Edit item</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Delete item"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item);
                }}
                className="cursor-pointer rounded p-1.5 text-text-faint hover:text-danger"
              >
                <Trash2 className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Delete item</TooltipContent>
          </Tooltip>
        </div>
      </TableCell>
    </TableRow>
  );
};

const ItemsSkeletonRows = () => (
  <>
    {Array.from({ length: 6 }).map((_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length anonymous skeleton placeholders, never reordered
      <TableRow key={i} className="hover:bg-transparent">
        {Array.from({ length: COLSPAN }).map((__, j) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length anonymous skeleton placeholders, never reordered
          <TableCell key={j}>
            <div className="h-3.5 w-full animate-pulse rounded bg-surface-raised" />
          </TableCell>
        ))}
      </TableRow>
    ))}
  </>
);

// Items have no created-at field; Zabbix assigns ids in increasing order, so id is creation order.
export type BrowseSort = "default" | "newest";

type ItemsBrowseTableProps = {
  items: AllItem[];
  allCount: number;
  loading: boolean;
  browseSearch: string;
  onSearchChange: (v: string) => void;
  browseHostFilter: string;
  onHostFilterChange: (v: string) => void;
  sort: BrowseSort;
  onSortChange: (v: BrowseSort) => void;
  hosts: Host[];
  selectedItemId: string | null;
  onSelectItem: (id: string | null) => void;
  onEdit: (item: AllItem) => void;
  onDelete: (item: AllItem) => void;
  isFav: (id: string) => boolean;
  toggleFav: (id: string) => void;
  onRefresh: () => void;
};

export const ItemsBrowseTable = ({
  items,
  allCount,
  loading,
  browseSearch,
  onSearchChange,
  browseHostFilter,
  onHostFilterChange,
  sort,
  onSortChange,
  hosts,
  selectedItemId,
  onSelectItem,
  onEdit,
  onDelete,
  isFav,
  toggleFav,
  onRefresh,
}: ItemsBrowseTableProps) => {
  const selectedItem = items.find((i) => i.itemid === selectedItemId) ?? null;
  const noHostChosen = !browseHostFilter;
  const unreachableHost =
    browseHostFilter && browseHostFilter !== ALL_HOSTS
      ? hosts.find((h) => h.host === browseHostFilter)
      : undefined;
  const primaryInterface = unreachableHost?.interfaces?.length
    ? (unreachableHost.interfaces.find((i) => i.type === "1") ?? unreachableHost.interfaces[0])
    : undefined;
  const showUnreachableAlert = primaryInterface?.available === "2";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        <Input
          placeholder="Search by name or key…"
          value={browseSearch}
          onChange={(e) => onSearchChange(e.target.value)}
          className="flex-1"
        />
        <div className="w-full sm:w-[220px]">
          <Combobox
            aria-label="Filter by host"
            placeholder="Choose a host"
            value={browseHostFilter}
            onChange={onHostFilterChange}
            options={[
              { value: ALL_HOSTS, label: "All hosts (slower)" },
              ...hosts.map((h) => ({ value: h.host, label: h.host })),
            ]}
          />
        </div>
        <Select value={sort} onValueChange={(v) => onSortChange(v as BrowseSort)}>
          <SelectTrigger aria-label="Sort items" className="w-full sm:w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Default order</SelectItem>
            <SelectItem value="newest">Newest first</SelectItem>
          </SelectContent>
        </Select>
        <span className="whitespace-nowrap text-xs text-text-muted">
          {loading
            ? "Loading…"
            : noHostChosen
              ? "No host chosen"
              : `${items.length} of ${allCount} items${allCount === 2000 ? " (limit)" : ""}`}
        </span>
        <Button size="sm" variant="outline" onClick={onRefresh} disabled={loading || noHostChosen}>
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {showUnreachableAlert && (
        <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
          <WifiOff className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong>Host agent unreachable.</strong> Zabbix cannot collect data from this host.
            Items showing a <strong>No data</strong> badge have not reported within their expected
            polling interval — values below are stale.
          </span>
        </div>
      )}

      <div className="max-h-[520px] overflow-auto rounded-[var(--radius-lg)] border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-9" />
              <TableHead>Name</TableHead>
              <TableHead className="whitespace-nowrap">Host</TableHead>
              <TableHead className="whitespace-nowrap">Status</TableHead>
              <TableHead className="whitespace-nowrap">Last Value</TableHead>
              <TableHead>Key</TableHead>
              <TableHead className="whitespace-nowrap">Interval</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead className="w-[90px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <ItemsSkeletonRows />
            ) : items.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={COLSPAN} className="py-8 text-center text-text-muted">
                  {noHostChosen ? (
                    <div className="flex flex-col items-center gap-2">
                      <span>Choose a host above to see its items.</span>
                      <button
                        type="button"
                        onClick={() => onHostFilterChange(ALL_HOSTS)}
                        className="cursor-pointer text-[0.8125rem] text-text underline-offset-4 hover:underline"
                      >
                        Or load every host's items (can take a while)
                      </button>
                    </div>
                  ) : browseSearch ? (
                    "No items match the search."
                  ) : browseHostFilter !== ALL_HOSTS ? (
                    "No items found on this host."
                  ) : (
                    "No items found."
                  )}
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <ItemRow
                  key={item.itemid}
                  item={item}
                  onOpenDrawer={(i) => onSelectItem(i.itemid)}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  isFav={isFav}
                  toggleFav={toggleFav}
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ItemDetailDrawer item={selectedItem} onClose={() => onSelectItem(null)} />
    </div>
  );
};
