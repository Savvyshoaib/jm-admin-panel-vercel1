import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, ArrowUpDown, GripVertical } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SortDirection = "asc" | "desc";

export type SortValue = string | number | null | undefined;

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Hide this column in the mobile card meta list (still shown in desktop table). */
  mobileHidden?: boolean;
  /**
   * Column sorting is on by default for all columns except `actions`.
   * Set `sortable: false` to opt out.
   */
  sortable?: boolean;
  /** Value used for sorting; defaults to a best-effort lookup on the row by `key`. */
  sortValue?: (row: T) => SortValue;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  page?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  /**
   * When set, rows can be drag-reordered. Receives the new id order for the
   * current `rows` array (full list passed in, not only the page slice).
   */
  onReorder?: (orderedIds: string[]) => void;
  /** Enables drag-and-drop row reordering (separate from column sorting). */
  sortable?: boolean;
  /** Initial column sort (e.g. newest-first created date). */
  defaultSortKey?: string;
  defaultSortDir?: SortDirection;
}

function compareSortValues(a: SortValue, b: SortValue, dir: SortDirection): number {
  const mul = dir === "asc" ? 1 : -1;
  if (a == null && b == null) return 0;
  if (a == null || a === "") return 1;
  if (b == null || b === "") return -1;
  if (typeof a === "number" && typeof b === "number") {
    if (!Number.isFinite(a) && !Number.isFinite(b)) return 0;
    if (!Number.isFinite(a)) return 1;
    if (!Number.isFinite(b)) return -1;
    return (a - b) * mul;
  }
  return (
    String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: "base",
    }) * mul
  );
}

function coerceSortValue(raw: unknown): SortValue {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "boolean") return raw ? 1 : 0;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    // ISO-ish dates → numeric for correct chronological sort
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed) || trimmed.endsWith("Z")) {
      const ts = Date.parse(trimmed);
      if (Number.isFinite(ts)) return ts;
    }
    return trimmed;
  }
  if (raw instanceof Date) {
    const ts = raw.getTime();
    return Number.isFinite(ts) ? ts : null;
  }
  if (Array.isArray(raw)) return raw.length;
  return String(raw);
}

const SORT_KEY_ALIASES: Record<string, string[]> = {
  name: ["name", "investorName", "fullName", "title", "fileName"],
  email: ["email"],
  phone: ["phone"],
  role: ["role"],
  status: ["status", "accountStatus"],
  assigned: ["assignedInvestorIds", "assignedCount"],
  login: ["lastLoginAt", "lastActiveAt"],
  invite: ["invitationStatus"],
  created: ["createdAt", "dateAdded"],
  added: ["createdAt", "dateAdded"],
  active: ["lastActiveAt", "lastLoginAt"],
  owned: ["ownedPropertyCount"],
  investorType: ["investorType"],
  agent: ["assignedAgentId", "agentName", "agent"],
  country: ["country"],
  nationality: ["nationality"],
  residency: ["residency", "residencyStatus"],
  development: ["developmentName", "developmentId"],
  price: ["price", "askingPrice", "listPrice"],
  beds: ["bedrooms", "beds"],
  type: ["type", "propertyType", "investorType", "contentType"],
  updated: ["updatedAt"],
  date: ["date", "createdAt", "occurredAt"],
  amount: ["amount", "value"],
  investor: ["investorName", "name", "investor"],
  property: ["propertyName", "property", "unitLabel"],
};

function defaultSortValueForKey<T>(row: T, key: string): SortValue {
  const record = row as Record<string, unknown>;
  if (Object.prototype.hasOwnProperty.call(record, key)) {
    return coerceSortValue(record[key]);
  }
  for (const alias of SORT_KEY_ALIASES[key] ?? []) {
    if (Object.prototype.hasOwnProperty.call(record, alias)) {
      return coerceSortValue(record[alias]);
    }
  }
  return null;
}

function columnIsSortable<T>(col: Column<T>): boolean {
  if (col.sortable === false) return false;
  if (col.key === "actions" || col.key === "action") return false;
  return true;
}

function DragHandle({
  listeners,
  attributes,
}: {
  listeners: ReturnType<typeof useSortable>["listeners"];
  attributes: ReturnType<typeof useSortable>["attributes"];
}) {
  return (
    <button
      type="button"
      className="inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
      aria-label="Drag to reorder"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      {...attributes}
      {...listeners}
    >
      <GripVertical className="size-4" aria-hidden />
    </button>
  );
}

function SortableTableRow<T>({
  row,
  columns,
  rowKey,
  onRowClick,
}: {
  row: T;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
}) {
  const id = rowKey(row);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
    position: isDragging ? "relative" : undefined,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      className={onRowClick ? "cursor-pointer" : undefined}
      onClick={() => onRowClick?.(row)}
    >
      <TableCell className="w-10 px-2" onClick={(e) => e.stopPropagation()}>
        <DragHandle listeners={listeners} attributes={attributes} />
      </TableCell>
      {columns.map((col) => (
        <TableCell
          key={col.key}
          className={cn(col.className, col.key === "actions" && "relative z-10")}
          onClick={
            col.key === "actions" ? (e) => e.stopPropagation() : undefined
          }
        >
          {col.cell(row)}
        </TableCell>
      ))}
    </TableRow>
  );
}

function SortableMobileCard<T>({
  row,
  primaryCol,
  metaCols,
  actionCol,
  rowKey,
  onRowClick,
}: {
  row: T;
  primaryCol?: Column<T>;
  metaCols: Column<T>[];
  actionCol?: Column<T>;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
}) {
  const id = rowKey(row);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      role={onRowClick ? "button" : undefined}
      tabIndex={onRowClick ? 0 : undefined}
      onClick={() => onRowClick?.(row)}
      onKeyDown={(e) => {
        if (!onRowClick) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onRowClick(row);
        }
      }}
      className={cn(
        "glass-panel w-full min-w-0 rounded-2xl p-4 text-left transition-all duration-200",
        onRowClick && "cursor-pointer hover:border-primary/40 hover:bg-card",
      )}
    >
      <div className="flex items-start gap-2">
        <DragHandle listeners={listeners} attributes={attributes} />
        <div className="min-w-0 flex-1">
          {primaryCol && (
            <div className="min-w-0 text-sm font-medium text-foreground">
              {primaryCol.cell(row)}
            </div>
          )}
          {metaCols.length > 0 && (
            <dl className="mt-3 grid grid-cols-1 gap-2.5">
              {metaCols.map((col) => (
                <div key={col.key} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{col.header}</dt>
                  <dd className="mt-0.5 min-w-0 break-words text-sm text-foreground [overflow-wrap:anywhere]">
                    {col.cell(row)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {actionCol && (
            <div
              className="mt-3 border-t border-border pt-3"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {actionCol.cell(row)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  emptyTitle = "No results",
  emptyDescription = "Try adjusting filters or create a new record.",
  page = 1,
  pageSize = 10,
  onPageChange,
  onReorder,
  sortable = Boolean(onReorder),
  defaultSortKey,
  defaultSortDir = "asc",
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDir, setSortDir] = useState<SortDirection>(defaultSortDir);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col || !columnIsSortable(col)) return rows;
    const getValue =
      col.sortValue ?? ((row: T) => defaultSortValueForKey(row, col.key));
    return [...rows].sort((a, b) =>
      compareSortValues(getValue(a), getValue(b), sortDir),
    );
  }, [rows, columns, sortKey, sortDir]);

  const pagingEnabled = Boolean(onPageChange);
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = pagingEnabled
    ? sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize)
    : sortedRows;
  const sliceIds = useMemo(() => slice.map(rowKey), [slice, rowKey]);

  const primaryCol = columns.find((c) => c.key !== "actions") ?? columns[0];
  const actionCol = columns.find((c) => c.key === "actions");
  const metaCols = columns.filter(
    (c) => c.key !== primaryCol?.key && c.key !== "actions" && !c.mobileHidden,
  );

  const toggleColumnSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    if (pagingEnabled && page !== 1) onPageChange?.(1);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    if (!onReorder || !sortable) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = rows.map(rowKey);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    onReorder(arrayMove(ids, oldIndex, newIndex));
  };

  if (sortedRows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const mobileList = sortable ? (
    <SortableContext items={sliceIds} strategy={verticalListSortingStrategy}>
      {slice.map((row) => (
        <SortableMobileCard
          key={rowKey(row)}
          row={row}
          primaryCol={primaryCol}
          metaCols={metaCols}
          actionCol={actionCol}
          rowKey={rowKey}
          onRowClick={onRowClick}
        />
      ))}
    </SortableContext>
  ) : (
    slice.map((row) => (
      <div
        key={rowKey(row)}
        role={onRowClick ? "button" : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        onClick={() => onRowClick?.(row)}
        onKeyDown={(e) => {
          if (!onRowClick) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onRowClick(row);
          }
        }}
        className={cn(
          "glass-panel w-full min-w-0 rounded-2xl p-4 text-left transition-all duration-200",
          onRowClick && "cursor-pointer hover:border-primary/35 hover:bg-white/6",
        )}
      >
        {primaryCol && (
          <div className="min-w-0 text-sm font-medium text-foreground">
            {primaryCol.cell(row)}
          </div>
        )}
        {metaCols.length > 0 && (
          <dl className="mt-3 grid grid-cols-1 gap-2.5">
            {metaCols.map((col) => (
              <div key={col.key} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{col.header}</dt>
                <dd className="mt-0.5 min-w-0 break-words text-sm text-foreground [overflow-wrap:anywhere]">
                  {col.cell(row)}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {actionCol && (
          <div
            className="mt-3 border-t border-border pt-3"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {actionCol.cell(row)}
          </div>
        )}
      </div>
    ))
  );

  const desktopTable = (
    <div className="glass-panel hidden w-full overflow-hidden rounded-2xl md:block">
      <div className="w-full overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-white/8 hover:bg-transparent">
              {sortable ? (
                <TableHead className="w-10 px-2">
                  <span className="sr-only">Reorder</span>
                </TableHead>
              ) : null}
              {columns.map((col) => {
                const canSort = columnIsSortable(col);
                const active = sortKey === col.key;
                return (
                  <TableHead key={col.key} className={col.className}>
                    {canSort ? (
                      <button
                        type="button"
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md text-left transition-colors hover:text-foreground",
                          active ? "text-foreground" : "text-muted-foreground",
                        )}
                        onClick={() => toggleColumnSort(col.key)}
                        aria-label={`Sort by ${col.header}`}
                      >
                        <span>{col.header}</span>
                        {active ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="size-3.5 shrink-0 text-primary" />
                          ) : (
                            <ArrowDown className="size-3.5 shrink-0 text-primary" />
                          )
                        ) : (
                          <ArrowUpDown className="size-3.5 shrink-0 opacity-50" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortable ? (
              <SortableContext
                items={sliceIds}
                strategy={verticalListSortingStrategy}
              >
                {slice.map((row) => (
                  <SortableTableRow
                    key={rowKey(row)}
                    row={row}
                    columns={columns}
                    rowKey={rowKey}
                    onRowClick={onRowClick}
                  />
                ))}
              </SortableContext>
            ) : (
              slice.map((row) => (
                <TableRow
                  key={rowKey(row)}
                  className={onRowClick ? "cursor-pointer" : undefined}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((col) => (
                    <TableCell
                      key={col.key}
                      className={cn(
                        col.className,
                        col.key === "actions" && "relative z-10",
                      )}
                      onClick={
                        col.key === "actions"
                          ? (e) => e.stopPropagation()
                          : undefined
                      }
                    >
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );

  const lists = (
    <>
      <div className="space-y-3 md:hidden">{mobileList}</div>
      {desktopTable}
    </>
  );

  return (
    <div className="w-full min-w-0 space-y-3">
      {sortable && onReorder ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          {lists}
        </DndContext>
      ) : (
        lists
      )}

      {pagingEnabled ? (
        <div className="flex w-full flex-col gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            Page {safePage} of {totalPages} · {sortedRows.length} total
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="min-h-10 flex-1 sm:min-h-8 sm:flex-none"
              disabled={safePage <= 1}
              onClick={() => onPageChange?.(safePage - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-10 flex-1 sm:min-h-8 sm:flex-none"
              disabled={safePage >= totalPages}
              onClick={() => onPageChange?.(safePage + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
