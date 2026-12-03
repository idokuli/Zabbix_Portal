"use client";
import {
  CheckCircle2,
  Pencil,
  Power,
  Router,
  Star,
  Tag,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DetailDrawer,
  DetailDrawerBody,
  DetailDrawerDivider,
  DetailDrawerFooter,
  DetailDrawerHeader,
  DetailDrawerSection,
} from "@/components/ui/detail-drawer";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { Host } from "../../app/api";
import { SEVERITIES } from "../../app/severity";
import { AvailabilityCell } from "./shared";

type DrawerItem = {
  itemid: string;
  name: string;
  key_: string;
  lastvalue: string;
  lastclock: number | null;
};
type DrawerTrigger = {
  triggerid: string;
  description: string;
  priority: number;
  value: number;
  lastchange: number;
  status: number;
};
type DrawerTemplate = { templateid: string; name: string };

const ItemsTable = ({
  items,
  isFavItem,
}: {
  items: DrawerItem[];
  isFavItem: (id: string) => boolean;
}) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>Item</TableHead>
        <TableHead className="text-right">Value</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {[...items]
        .sort((a, b) => (isFavItem(b.itemid) ? 1 : 0) - (isFavItem(a.itemid) ? 1 : 0))
        .slice(0, 30)
        .map((item) => (
          <TableRow key={item.itemid}>
            <TableCell>
              <div className="flex min-w-0 items-center gap-1.5">
                {isFavItem(item.itemid) && (
                  <Star className="size-[13px] shrink-0 fill-warning text-warning" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-text">{item.name}</p>
                  <p className="truncate font-mono text-[0.68rem] text-text-faint">{item.key_}</p>
                </div>
              </div>
            </TableCell>
            <TableCell className="text-right">
              {item.lastvalue !== "" && (
                <span className="font-mono text-sm font-semibold text-accent">
                  {item.lastvalue.length > 20 ? `${item.lastvalue.slice(0, 20)}…` : item.lastvalue}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
    </TableBody>
  </Table>
);

const TriggersTable = ({
  triggers,
  isFavTrigger,
}: {
  triggers: DrawerTrigger[];
  isFavTrigger: (id: string) => boolean;
}) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>Trigger</TableHead>
        <TableHead className="text-right">Severity</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {[...triggers]
        .sort((a, b) => (isFavTrigger(b.triggerid) ? 1 : 0) - (isFavTrigger(a.triggerid) ? 1 : 0))
        .map((trigger) => {
          const prio = SEVERITIES[trigger.priority] ?? SEVERITIES[0];
          const isProblem = trigger.value === 1;
          return (
            <TableRow key={trigger.triggerid}>
              <TableCell>
                <div className="flex min-w-0 items-center gap-1.5">
                  {isFavTrigger(trigger.triggerid) && (
                    <Star className="size-[13px] shrink-0 fill-warning text-warning" />
                  )}
                  {isProblem ? (
                    <TriangleAlert className="size-[15px] shrink-0 text-danger" />
                  ) : (
                    <CheckCircle2 className="size-[15px] shrink-0 text-success" />
                  )}
                  <p
                    className={cn(
                      "truncate text-sm font-medium",
                      isProblem ? "text-danger" : "text-text",
                    )}
                  >
                    {trigger.description}
                  </p>
                </div>
              </TableCell>
              <TableCell className="text-right">
                <span className="text-xs font-semibold" style={{ color: prio.color }}>
                  {prio.label}
                </span>
              </TableCell>
            </TableRow>
          );
        })}
    </TableBody>
  </Table>
);

const primaryHostInterface = (host: Host) =>
  host.interfaces?.find((i) => i.type === "1") ?? host.interfaces?.[0];

export const HostDetailDrawer = ({
  selectedHost,
  onClose,
  drawerLoading,
  drawerItems,
  drawerTriggers,
  drawerTemplates,
  isFavItem,
  isFavTrigger,
  onEdit,
  onToggleStatus,
  onDelete,
}: {
  selectedHost: Host | null;
  onClose: () => void;
  drawerLoading: boolean;
  drawerItems: DrawerItem[];
  drawerTriggers: DrawerTrigger[];
  drawerTemplates: DrawerTemplate[];
  isFavItem: (id: string) => boolean;
  isFavTrigger: (id: string) => boolean;
  onEdit: (host: Host) => void;
  onToggleStatus: (host: Host) => void;
  onDelete: (host: Host) => void;
}) => (
  <DetailDrawer open={!!selectedHost} onOpenChange={(v) => !v && onClose()}>
    {selectedHost && (
      <>
        <DetailDrawerHeader
          icon={<Router className="size-[18px] text-accent" />}
          title={selectedHost.host}
          badges={
            <Badge
              variant={selectedHost.status === "0" ? "success" : "neutral"}
              className="border-0"
            >
              {selectedHost.status === "0" ? "Enabled" : "Disabled"}
            </Badge>
          }
          meta={
            <>
              <AvailabilityCell interfaces={selectedHost.interfaces} />
              {(() => {
                const iface = primaryHostInterface(selectedHost);
                return iface ? (
                  <span className="font-mono text-xs text-text-muted">
                    {iface.ip}:{iface.port}
                  </span>
                ) : null;
              })()}
              {(selectedHost.problem_count ?? 0) > 0 && (
                <Badge variant="danger" className="gap-1 border-0">
                  <TriangleAlert className="size-3" />
                  {selectedHost.problem_count} problem{selectedHost.problem_count !== 1 ? "s" : ""}
                </Badge>
              )}
            </>
          }
          onClose={onClose}
        />

        <DetailDrawerBody loading={drawerLoading}>
          <DetailDrawerSection label="Groups">
            {selectedHost.groups && selectedHost.groups.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedHost.groups.map((g) => (
                  <Badge key={g.groupid} variant="neutral">
                    {g.name}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-text-faint">No groups assigned</p>
            )}
          </DetailDrawerSection>

          <DetailDrawerSection label="Templates">
            {drawerTemplates.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {drawerTemplates.map((t) => (
                  <Badge key={t.templateid} variant="accent">
                    {t.name}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-text-faint">No templates linked</p>
            )}
          </DetailDrawerSection>

          {selectedHost.tags && selectedHost.tags.length > 0 && (
            <DetailDrawerSection label="Tags">
              <div className="flex flex-wrap gap-1.5">
                {selectedHost.tags.map((t) => (
                  <Badge key={`${t.tag}:${t.value}`} variant="neutral" className="gap-1">
                    <Tag className="size-3" />
                    {t.tag}
                    {t.value ? `: ${t.value}` : ""}
                  </Badge>
                ))}
              </div>
            </DetailDrawerSection>
          )}

          {selectedHost.interfaces && selectedHost.interfaces.length > 0 && (
            <DetailDrawerSection label={`Interfaces (${selectedHost.interfaces.length})`}>
              <div className="flex flex-col gap-1.5">
                {selectedHost.interfaces.map((iface) => (
                  <div
                    key={`${iface.type}:${iface.ip}:${iface.port}`}
                    className="flex items-center justify-between gap-2 border-b border-border/50 py-1.5 last:border-0"
                  >
                    <span className="font-mono text-sm text-text">
                      {iface.ip}:{iface.port}
                    </span>
                    <span className="text-xs text-text-muted">
                      {iface.type === "1" ? "Agent" : iface.type === "2" ? "SNMP" : "Other"}
                    </span>
                  </div>
                ))}
              </div>
            </DetailDrawerSection>
          )}

          <DetailDrawerDivider />

          <DetailDrawerSection label={`Items (${drawerItems.length})`}>
            {drawerItems.length === 0 ? (
              <p className="text-xs text-text-faint">No items found</p>
            ) : (
              <>
                <ItemsTable items={drawerItems} isFavItem={isFavItem} />
                {drawerItems.length > 30 && (
                  <p className="mt-1 pl-1 text-xs text-text-faint">
                    +{drawerItems.length - 30} more items — use the Items page to view all
                  </p>
                )}
              </>
            )}
          </DetailDrawerSection>

          <DetailDrawerDivider />

          <DetailDrawerSection label={`Triggers (${drawerTriggers.length})`}>
            {drawerTriggers.length === 0 ? (
              <p className="text-xs text-text-faint">No triggers found</p>
            ) : (
              <TriggersTable triggers={drawerTriggers} isFavTrigger={isFavTrigger} />
            )}
          </DetailDrawerSection>
        </DetailDrawerBody>

        <DetailDrawerFooter>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => onEdit(selectedHost)}
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => onToggleStatus(selectedHost)}
          >
            <Power className="size-3.5" />
            {selectedHost.status === "0" ? "Disable" : "Enable"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto gap-1.5 text-danger hover:bg-danger-soft"
            onClick={() => onDelete(selectedHost)}
          >
            <Trash2 className="size-3.5" />
            Delete
          </Button>
        </DetailDrawerFooter>
      </>
    )}
  </DetailDrawer>
);
