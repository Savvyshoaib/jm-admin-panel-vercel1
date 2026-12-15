import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { getUploadProgress, subscribeUploadProgress } from "@/services/uploadsApi";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { LoadingBlock } from "@/components/admin/LoadingBlock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate } from "@/lib/format";
import type { DocumentAsset, Folder, Investor } from "@/models";
import { listDocuments, listFolders, listInvestors, saveDocument } from "@/services/api";

export function DocumentsPage() {
  const { user, canMutate } = useAuth();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [docs, setDocs] = useState<DocumentAsset[]>([]);
  const [investors, setInvestors] = useState<Investor[]>([]);
  const [folderId, setFolderId] = useState<string | "all">("all");
  const [investorId, setInvestorId] = useState<string | "all">("all");
  const [fileName, setFileName] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploadPct = useSyncExternalStore(subscribeUploadProgress, getUploadProgress, () => null);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    if (!user) return;
    const [f, d, inv] = await Promise.all([
      listFolders(),
      listDocuments(),
      listInvestors({ role: user.role, userId: user.id }),
    ]);
    setFolders(f);
    setDocs(d);
    setInvestors(inv);
    setLoading(false);
  };

  useEffect(() => { reload(); }, [user]);

  const visibleFolders = folders.filter((f) => !f.isTemplate || investorId === "templates");
  const investorFolders = folders.filter((f) =>
    investorId === "all" ? !f.isTemplate : f.investorId === investorId,
  );

  const filteredDocs = docs.filter((d) => {
    if (investorId !== "all" && d.investorId !== investorId) return false;
    if (folderId !== "all" && d.folderId !== folderId) return false;
    return true;
  });

  const columns: Column<DocumentAsset>[] = [
    { key: "name", header: "File", cell: (r) => r.name },
    {
      key: "cat",
      header: "Category",
      sortValue: (r) => r.category,
      cell: (r) => r.category,
    },
    {
      key: "investor",
      header: "Investor",
      sortValue: (r) =>
        investors.find((i) => i.id === r.investorId)?.name ?? "",
      cell: (r) => investors.find((i) => i.id === r.investorId)?.name ?? "—",
    },
    {
      key: "vis",
      header: "Visibility",
      sortValue: (r) => r.visibility,
      cell: (r) => <StatusBadge value={r.visibility} />,
    },
    {
      key: "up",
      header: "Uploaded",
      sortValue: (r) => (r.uploadedAt ? Date.parse(r.uploadedAt) : null),
      cell: (r) => formatDate(r.uploadedAt),
    },
    {
      key: "exp",
      header: "Expiry",
      sortValue: (r) => (r.expiryDate ? Date.parse(r.expiryDate) : null),
      cell: (r) => formatDate(r.expiryDate),
    },
    {
      key: "ver",
      header: "Version",
      sortValue: (r) => r.version,
      cell: (r) => `v${r.version}`,
    },
    {
      key: "dl",
      header: "Downloads",
      sortValue: (r) => r.downloadCount,
      cell: (r) => r.downloadCount,
    },
  ];

  if (loading) return <LoadingBlock variant="table" />;

  return (
    <div>
      <PageHeader
        title="Documents"
        description="Folders, visibility, and investor assignment. Upload uses POST /admin/documents."
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Investor</p>
          <Select value={investorId} onValueChange={setInvestorId}>
            <SelectTrigger className="w-full sm:w-[220px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All documents</SelectItem>
              <SelectItem value="templates">Standard templates</SelectItem>
              {investors.map((i) => (
                <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Folder</p>
          <Select value={folderId} onValueChange={setFolderId}>
            <SelectTrigger className="w-full sm:w-[220px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All folders</SelectItem>
              {(investorId === "templates" ? folders.filter((f) => f.isTemplate) : investorFolders).map((f) => (
                <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mb-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(investorId === "templates" ? folders.filter((f) => f.isTemplate) : investorFolders).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFolderId(f.id)}
            className="glass-panel rounded-2xl px-4 py-3 text-left text-sm transition-all hover:border-primary/35 hover:bg-white/6"
          >
            <p className="font-medium">{f.name}</p>
            <p className="text-xs text-muted-foreground">{f.category}</p>
          </button>
        ))}
        {visibleFolders.length === 0 && investorId !== "templates" && (
          <p className="text-sm text-muted-foreground">No folders for this filter.</p>
        )}
      </div>

      {canMutate("documents") && (
        <div className="mb-4 flex flex-col gap-2 rounded-md border border-border p-4 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <p className="text-xs text-muted-foreground">File</p>
            <Input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setUploadFile(file);
                if (file && !fileName.trim()) setFileName(file.name);
              }}
            />
            <p className="text-xs text-muted-foreground">PDF, Word, Excel, PowerPoint, TXT or CSV. Max 100 MB.</p>
          </div>
          <div className="flex-1 space-y-1">
            <p className="text-xs text-muted-foreground">Display name</p>
            <Input
              placeholder="Contract"
              disabled={uploading}
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
            />
          </div>
          <Button
            disabled={!uploadFile || uploading}
            onClick={async () => {
              if (!uploadFile || uploading) return;
              setUploading(true);
              try {
                await saveDocument({
                  file: uploadFile,
                  name: fileName.trim() || uploadFile.name,
                  folderId: folderId === "all" ? null : folderId,
                  investorId:
                    investorId === "all" || investorId === "templates"
                      ? null
                      : investorId,
                  category: "legal",
                  visibility: "both",
                });
                setFileName("");
                setUploadFile(null);
                toast.success("Document uploaded");
                reload();
              } catch (err) {
                toast.error(
                  err instanceof Error ? err.message : "Unable to upload document.",
                );
              } finally {
                setUploading(false);
              }
            }}
          >
            {uploading ? (uploadPct != null ? `Uploading ${uploadPct}%` : "Uploading…") : "Upload"}
          </Button>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={filteredDocs}
        rowKey={(r) => r.id}
        defaultSortKey="up"
        defaultSortDir="desc"
      />
    </div>
  );
}
