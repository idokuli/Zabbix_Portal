"use client";
import {
  type ColumnDef,
  type ColumnFiltersState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type OnChangeFn,
  type Row,
  type RowSelectionState,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ListFilter, Loader2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

// A single generic table shared by every migrated list page (Hosts, Items,
// Triggers, Users, …) instead of each view hand-rolling its own <table> —
// keeps sorting/empty/loading states and row styling consistent across the
// whole app. Column defs (TanStack's `ColumnDef<T>[]`) stay page-specific.
// How a column is filtered from its header. `text` is a "contains" box; `select` is a pick list
// (the picked option's `value` is what the column's `filterFn` receives). The matching is each
// column's own `filterFn` — this only describes the control.
export type ColumnFilterConfig =
  | { type: "text"; placeholder?: string }
  | { type: "select"; options: Array<{ value: string; label: string }> };

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  loading?: boolean;
  emptyState?: React.ReactNode;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  getRowId?: (row: TData) => string;
  onRowClick?: (row: TData) => void;
  /** Column id -> the filter control shown in that column's header. Columns not listed have none. */
  filters?: Record<string, ColumnFilterConfig>;
  className?: string;
}

const ColumnFilter = ({
  label,
  config,
  value,
  onChange,
}: {
  label: string;
  config: ColumnFilterConfig;
  value: string | undefined;
  onChange: (next: string | undefined) => void;
}) => {
  const active = value !== undefined && value !== "";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filter by ${label}`}
          className={cn(
            "relative cursor-pointer rounded p-0.5 transition-colors",
            active ? "text-text" : "text-text-faint hover:text-text",
          )}
        >
          <ListFilter className="size-3.5" />
          {active && (
            <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-accent" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-2">
        {config.type === "text" ? (
          <Input
            autoFocus
            value={value ?? ""}
            placeholder={config.placeholder ?? `Filter ${label.toLowerCase()}…`}
            onChange={(e) => onChange(e.target.value || undefined)}
            aria-label={`Filter by ${label}`}
          />
        ) : (
          <div className="flex flex-col gap-0.5">
            {[{ value: "", label: "All" }, ...config.options].map((o) => {
              const selected = o.value === "" ? !active : value === o.value;
              return (
                <button
                  key={o.value || "__all__"}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange(o.value === "" ? undefined : o.value)}
                  className={cn(
                    "cursor-pointer rounded px-2 py-1.5 text-left text-[0.8125rem] normal-case transition-colors",
                    selected
                      ? "bg-surface-raised font-medium text-text"
                      : "text-text-muted hover:bg-surface-raised/60 hover:text-text",
                  )}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        )}
        {active && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="mt-2 w-full cursor-pointer rounded px-2 py-1 text-left text-xs normal-case text-text-muted hover:text-text"
          >
            Clear filter
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
};

export const DataTable = <TData,>({
  columns,
  data,
  loading,
  emptyState,
  sorting,
  onSortingChange,
  rowSelection,
  onRowSelectionChange,
  getRowId,
  onRowClick,
  filters,
  className,
}: DataTableProps<TData>) => {
  // Sorting and column filters are the table's own unless a page wants to drive them. Without
  // this, a page that passed no `sorting` left the header arrows clickable but inert.
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const table = useReactTable({
    data,
    columns,
    state: { sorting: sorting ?? internalSorting, columnFilters, rowSelection: rowSelection ?? {} },
    onSortingChange: onSortingChange ?? setInternalSorting,
    onColumnFiltersChange: setColumnFilters,
    getFilteredRowModel: getFilteredRowModel(),
    onRowSelectionChange,
    getRowId: getRowId as ((row: TData, index: number) => string) | undefined,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    enableRowSelection: !!onRowSelectionChange,
  });

  const rows = table.getRowModel().rows;

  return (
    <Table className={className}>
      <TableHeader>
        {table.getHeaderGroups().map((hg) => (
          <TableRow key={hg.id} className="hover:bg-transparent">
            {hg.headers.map((header) => {
              const sortable = header.column.getCanSort();
              const sortDir = header.column.getIsSorted();
              return (
                <TableHead
                  key={header.id}
                  style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                >
                  {header.isPlaceholder ? null : (
                    <div className="flex items-center gap-1.5">
                      {sortable ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="flex cursor-pointer items-center gap-1 hover:text-text"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sortDir === "asc" ? (
                            <ArrowUp className="size-3" />
                          ) : sortDir === "desc" ? (
                            <ArrowDown className="size-3" />
                          ) : (
                            <ArrowUpDown className="size-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                      {filters?.[header.column.id] && (
                        <ColumnFilter
                          label={String(header.column.columnDef.header ?? header.column.id)}
                          config={filters[header.column.id] as ColumnFilterConfig}
                          value={header.column.getFilterValue() as string | undefined}
                          onChange={(v) => header.column.setFilterValue(v)}
                        />
                      )}
                    </div>
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {loading ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columns.length} className="h-32 text-center font-sans">
              <div className="flex items-center justify-center gap-2 text-text-muted">
                <Loader2 className="size-4 animate-spin" />
                Loading…
              </div>
            </TableCell>
          </TableRow>
        ) : rows.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columns.length} className="h-32 text-center font-sans">
              {columnFilters.length > 0 ? (
                <div className="flex flex-col items-center gap-2 text-text-muted">
                  <span>Nothing matches the column filters.</span>
                  <button
                    type="button"
                    onClick={() => setColumnFilters([])}
                    className="cursor-pointer text-[0.8125rem] text-text underline-offset-4 hover:underline"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                (emptyState ?? <span className="text-text-faint">No results</span>)
              )}
            </TableCell>
          </TableRow>
        ) : (
          rows.map((row: Row<TData>) => (
            <TableRow
              key={row.id}
              data-state={row.getIsSelected() ? "selected" : undefined}
              onClick={onRowClick ? () => onRowClick(row.original) : undefined}
              className={cn("group/row", onRowClick && "cursor-pointer")}
            >
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
};
