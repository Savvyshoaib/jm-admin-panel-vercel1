import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileSpreadsheet, ListFilter, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/PageHeader";
import { FilterBar } from "@/components/admin/FilterBar";
import { SearchableMultiSelect } from "@/components/admin/SearchableMultiSelect";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { EmptyState } from "@/components/admin/EmptyState";
import { LoadingBlock } from "@/components/admin/LoadingBlock";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useUploadProgress } from "@/contexts/UploadProgressContext";
import { ApiError } from "@/lib/apiClient";
import { formatDateTime, titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  fetchAllDataExportRows,
  type DataExportBatch,
  type DataExportRow,
} from "@/services/dataExportsApi";

type UploadListFilters = {
  countries: string[];
  nationalities: string[];
  residencies: string[];
  invitations: string[];
};

const EMPTY_FILTERS: UploadListFilters = {
  countries: [],
  nationalities: [],
  residencies: [],
  invitations: [],
};

function countActiveFilters(filters: UploadListFilters): number {
  return (
    filters.countries.length +
    filters.nationalities.length +
    filters.residencies.length +
    filters.invitations.length
  );
}

function uniqueSortedLabels(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

function isExcelFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".xlsx") ||
    name.endsWith(".xls") ||
    name.endsWith(".csv") ||
    file.type.includes("sheet") ||
    file.type.includes("excel") ||
    file.type === "text/csv"
  );
}

function inviteLabel(status: string): string {
  const s = status.toLowerCase();
  if (s === "accepted" || s === "active") return "active";
  if (!s || s === "none") return "pending";
  return s;
}

export function ExcelUploadPage() {
  const { canMutate } = useAuth();
  const { active: uploading, importVersion, startExcelImport } =
    useUploadProgress();
  const inputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [inviteQuickFilter, setInviteQuickFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<DataExportRow[]>([]);
  const [batches, setBatches] = useState<DataExportBatch[]>([]);
  const [activeBatch, setActiveBatch] = useState<DataExportBatch | null>(null);
  const [listLoading, setListLoading] = useState(true);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openFilterKey, setOpenFilterKey] = useState<string | null>(null);
  const [appliedFilters, setAppliedFilters] =
    useState<UploadListFilters>(EMPTY_FILTERS);
  const [draftFilters, setDraftFilters] =
    useState<UploadListFilters>(EMPTY_FILTERS);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const refreshList = useCallback(async () => {
    const { batches: items, rows: allRows } = await fetchAllDataExportRows({
      limit: 100,
      offset: 0,
    });
    setBatches(items);
    setActiveBatch(items[0] ?? null);
    setRows(allRows);
    return items;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    void refreshList()
      .catch((err: unknown) => {
        if (cancelled) return;
        toast.error(
          err instanceof ApiError ? err.message : "Unable to load uploads.",
        );
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshList]);

  useEffect(() => {
    if (importVersion === 0) return;
    void refreshList()
      .then(() => setPage(1))
      .catch(() => undefined);
  }, [importVersion, refreshList]);

  const activeFilterCount = countActiveFilters(appliedFilters);

  const lastUpdatedAt = useMemo(() => {
    return batches.reduce<string | null>((best, b) => {
      if (!b.createdAt) return best;
      if (!best) return b.createdAt;
      return Date.parse(b.createdAt) >= Date.parse(best) ? b.createdAt : best;
    }, activeBatch?.createdAt ?? null);
  }, [batches, activeBatch]);

  const countryOptions = useMemo(
    () =>
      uniqueSortedLabels(rows.map((r) => r.country)).map((label) => ({
        value: label,
        label,
      })),
    [rows],
  );

  const nationalityOptions = useMemo(
    () =>
      uniqueSortedLabels(rows.map((r) => r.nationality)).map((label) => ({
        value: label,
        label,
      })),
    [rows],
  );

  const residencyOptions = useMemo(
    () =>
      uniqueSortedLabels(rows.map((r) => r.residency)).map((label) => ({
        value: label,
        label: titleCase(label),
      })),
    [rows],
  );

  const invitationOptions = useMemo(
    () =>
      uniqueSortedLabels(rows.map((r) => inviteLabel(r.invitationStatus))).map(
        (label) => ({
          value: label,
          label: titleCase(label),
        }),
      ),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return rows.filter((r) => {
      const invite = inviteLabel(r.invitationStatus);

      if (q) {
        const matchesSearch =
          r.name.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.nationality.toLowerCase().includes(q) ||
          r.country.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q) ||
          r.residency.toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      if (inviteQuickFilter !== "all" && invite !== inviteQuickFilter) {
        return false;
      }

      if (
        appliedFilters.countries.length > 0 &&
        !appliedFilters.countries.includes(r.country)
      ) {
        return false;
      }

      if (
        appliedFilters.nationalities.length > 0 &&
        !appliedFilters.nationalities.includes(r.nationality)
      ) {
        return false;
      }

      if (
        appliedFilters.residencies.length > 0 &&
        !appliedFilters.residencies.includes(r.residency)
      ) {
        return false;
      }

      if (
        appliedFilters.invitations.length > 0 &&
        !appliedFilters.invitations.includes(invite)
      ) {
        return false;
      }

      return true;
    });
  }, [rows, search, inviteQuickFilter, appliedFilters]);

  const openFilters = () => {
    setDraftFilters(appliedFilters);
    setOpenFilterKey(null);
    setFiltersOpen(true);
  };

  const applyDraftFilters = () => {
    setAppliedFilters(draftFilters);
    setPage(1);
    setOpenFilterKey(null);
    setFiltersOpen(false);
  };

  const clearDraftFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
  };

  const clearAppliedFilters = () => {
    setAppliedFilters(EMPTY_FILTERS);
    setDraftFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const pickFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!isExcelFile(file)) {
      toast.error("Please choose an Excel or CSV file (.xlsx, .xls, .csv).");
      return;
    }
    setPendingFile(file);
  };

  const applyUpload = () => {
    if (!pendingFile) {
      toast.error("Choose a file to upload.");
      return;
    }
    if (uploading) return;

    const file = pendingFile;
    setUploadOpen(false);
    setPendingFile(null);
    setDragOver(false);
    startExcelImport(file);
  };

  const columns: Column<DataExportRow>[] = [
    {
      key: "name",
      header: "Investor",
      cell: (row) => (
        <span className="font-medium text-foreground">
          {row.name || "—"}
        </span>
      ),
    },
    {
      key: "email",
      header: "Email",
      cell: (row) => (
        <span className="text-muted-foreground">{row.email || "—"}</span>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      cell: (row) => (
        <span className="tabular-nums text-muted-foreground">
          {row.phone || "—"}
        </span>
      ),
      mobileHidden: true,
    },
    {
      key: "country",
      header: "Country",
      cell: (row) => row.country || "—",
      mobileHidden: true,
    },
    {
      key: "nationality",
      header: "Nationality",
      cell: (row) => row.nationality || "—",
      mobileHidden: true,
    },
    {
      key: "residency",
      header: "Residency",
      cell: (row) =>
        row.residency ? <StatusBadge value={row.residency} /> : "—",
      mobileHidden: true,
    },
    {
      key: "invite",
      header: "Invitation",
      sortValue: (row) => inviteLabel(row.invitationStatus),
      cell: (row) => <StatusBadge value={inviteLabel(row.invitationStatus)} />,
    },
  ];

  return (
    <div className="relative w-full">
      <PageHeader
        title="Data upload"
        description="Upload an Excel file to import investors into the platform."
        actions={
          canMutate("investors") ? (
            <Button
              type="button"
              className="w-full gap-2 sm:w-auto"
              disabled={uploading}
              onClick={() => {
                setPendingFile(null);
                setUploadOpen(true);
              }}
            >
              <Upload className="size-4" />
              {uploading ? "Uploading…" : "Upload Excel file"}
            </Button>
          ) : undefined
        }
      />

      {batches.length > 0 ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary" className="gap-1.5 font-normal">
            <FileSpreadsheet className="size-3.5" />
            Last updated: {formatDateTime(lastUpdatedAt)}
          </Badge>
        </div>
      ) : null}

      <FilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search name, email, nationality…"
        searchActions={
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            onClick={openFilters}
            aria-label={
              activeFilterCount > 0
                ? `Filters, ${activeFilterCount} applied`
                : "Open filters"
            }
          >
            <ListFilter className="size-4" />
            Filters
            {activeFilterCount > 0 ? (
              <Badge
                variant="default"
                className="h-5 min-w-5 px-1.5 tabular-nums"
              >
                {activeFilterCount}
              </Badge>
            ) : null}
          </Button>
        }
      >
        <Select
          value={inviteQuickFilter}
          onValueChange={(v) => {
            setInviteQuickFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Invitation" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All invitations</SelectItem>
            {invitationOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      {activeFilterCount > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            {activeFilterCount} filter
            {activeFilterCount === 1 ? "" : "s"} applied
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={clearAppliedFilters}
          >
            Clear all
          </Button>
        </div>
      ) : null}

      {listLoading ? (
        <LoadingBlock label="Loading uploads…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No upload rows yet"
          description="Upload an Excel or CSV file to import investors. Rows from the API appear here."
          action={
            canMutate("investors") ? (
              <Button
                type="button"
                className="gap-2"
                disabled={uploading}
                onClick={() => {
                  setPendingFile(null);
                  setUploadOpen(true);
                }}
              >
                <Upload className="size-4" />
                {uploading ? "Uploading…" : "Upload Excel file"}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <DataTable
          columns={columns}
          rows={filtered}
          rowKey={(row) => row.id}
          page={page}
          pageSize={15}
          onPageChange={setPage}
          emptyTitle="No matches"
          emptyDescription="Try a different search or clear filters."
        />
      )}

      <Sheet
        open={filtersOpen}
        onOpenChange={(open) => {
          setFiltersOpen(open);
          if (open) {
            setDraftFilters(appliedFilters);
            setOpenFilterKey(null);
          } else {
            setOpenFilterKey(null);
          }
        }}
      >
        <SheetContent
          side="right"
          className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
        >
          <SheetHeader className="shrink-0 border-b border-border pr-12">
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>
              Use search inside each dropdown. Select multiple values per group.
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            <div className="space-y-5">
              <SearchableMultiSelect
                id="upload-filter-country"
                label="Country"
                values={draftFilters.countries}
                onValuesChange={(countries) =>
                  setDraftFilters((prev) => ({ ...prev, countries }))
                }
                options={countryOptions}
                placeholder="All countries"
                searchPlaceholder="Search country…"
                emptyMessage="No countries found"
                open={openFilterKey === "country"}
                onOpenChange={(open) =>
                  setOpenFilterKey(open ? "country" : null)
                }
              />

              <SearchableMultiSelect
                id="upload-filter-nationality"
                label="Nationality"
                values={draftFilters.nationalities}
                onValuesChange={(nationalities) =>
                  setDraftFilters((prev) => ({ ...prev, nationalities }))
                }
                options={nationalityOptions}
                placeholder="All nationalities"
                searchPlaceholder="Search nationality…"
                emptyMessage="No nationalities found"
                open={openFilterKey === "nationality"}
                onOpenChange={(open) =>
                  setOpenFilterKey(open ? "nationality" : null)
                }
              />

              <SearchableMultiSelect
                id="upload-filter-residency"
                label="Residency"
                values={draftFilters.residencies}
                onValuesChange={(residencies) =>
                  setDraftFilters((prev) => ({ ...prev, residencies }))
                }
                options={residencyOptions}
                placeholder="All residencies"
                searchPlaceholder="Search residency…"
                emptyMessage="No residencies found"
                open={openFilterKey === "residency"}
                onOpenChange={(open) =>
                  setOpenFilterKey(open ? "residency" : null)
                }
              />

              <SearchableMultiSelect
                id="upload-filter-invitation"
                label="Invitation"
                values={draftFilters.invitations}
                onValuesChange={(invitations) =>
                  setDraftFilters((prev) => ({ ...prev, invitations }))
                }
                options={invitationOptions}
                placeholder="All invitations"
                searchPlaceholder="Search invitation…"
                emptyMessage="No invitation statuses found"
                open={openFilterKey === "invitation"}
                onOpenChange={(open) =>
                  setOpenFilterKey(open ? "invitation" : null)
                }
              />
            </div>
          </div>

          <SheetFooter className="shrink-0 border-t border-border bg-background sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={clearDraftFilters}
              disabled={countActiveFilters(draftFilters) === 0}
            >
              Clear
            </Button>
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={applyDraftFilters}
            >
              Apply
              {countActiveFilters(draftFilters) > 0
                ? ` (${countActiveFilters(draftFilters)})`
                : ""}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open);
          if (!open) {
            setPendingFile(null);
            setDragOver(false);
          }
        }}
      >
        <DialogContent className="overflow-hidden border-white/10 bg-card/95 p-0 shadow-[0_0_40px_color-mix(in_oklab,var(--primary)_12%,transparent)] sm:max-w-md">
          <div className="border-b border-white/8 px-6 pb-4 pt-6">
            <DialogHeader className="gap-2 text-left">
              <DialogTitle className="text-lg tracking-tight">
                Upload Excel file
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed">
                Drop your investor sheet here. We&apos;ll import new rows in the
                background so you can keep working.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="space-y-4 px-6 py-5">
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              className="sr-only"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragEnter={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setDragOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "group flex w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-11 text-center transition-all duration-200",
                dragOver
                  ? "border-primary/70 bg-primary/10 shadow-[inset_0_0_40px_color-mix(in_oklab,var(--primary)_12%,transparent)]"
                  : "border-white/15 bg-white/[0.03] hover:border-primary/40 hover:bg-white/[0.05]",
              )}
            >
              <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30 shadow-[0_0_24px_color-mix(in_oklab,var(--primary)_25%,transparent)] transition-transform duration-200 group-hover:scale-[1.03]">
                <Upload className="size-5" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  Drop Excel here, or click to browse
                </p>
                <p className="text-xs text-muted-foreground">
                  .xlsx · .xls · .csv
                </p>
              </div>
              {pendingFile ? (
                <Badge
                  variant="secondary"
                  className="max-w-full gap-1.5 truncate font-normal ring-1 ring-primary/20"
                >
                  <FileSpreadsheet className="size-3.5 shrink-0" />
                  <span className="truncate">{pendingFile.name}</span>
                </Badge>
              ) : null}
            </button>
          </div>

          <DialogFooter className="gap-2 border-t border-white/8 bg-white/[0.02] px-6 py-4 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setUploadOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="gap-2 shadow-[0_0_20px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
              onClick={applyUpload}
              disabled={!pendingFile}
            >
              <Upload className="size-4" />
              Start upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
