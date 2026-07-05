"use client";

import { useState, useEffect, useRef } from "react";
import { DashboardShell } from "@/components/dashboards/dashboard-shell";
import { BentoCard } from "@/components/shared/bento-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  File, FileText, Image, FileSpreadsheet, FileArchive,
  Upload, Trash2, Download, Search, FolderOpen, Loader2, X, Plus,
} from "lucide-react";

interface WorkspaceFile {
  id: number;
  fileName: string;
  fileType: string;
  fileSize?: number;
  fileUrl: string;
  description?: string;
  folder?: string;
  uploadedById?: number;
  uploadedBy?: { id: number; name: string };
  createdAt: string;
}

const FILE_ICONS: Record<string, typeof File> = {
  "image/jpeg": Image, "image/png": Image, "image/gif": Image, "image/webp": Image,
  "application/pdf": FileText,
  "text/plain": FileText, "text/csv": FileSpreadsheet,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": FileSpreadsheet,
  "application/vnd.ms-excel": FileSpreadsheet,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": FileText,
  "application/msword": FileText,
  "application/zip": FileArchive, "application/x-zip-compressed": FileArchive,
};

function fileIcon(mime: string) {
  const Icon = FILE_ICONS[mime] || File;
  return <Icon className="h-8 w-8 text-muted-foreground" />;
}

function formatSize(bytes?: number): string {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileLibraryPage() {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function loadFiles() {
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedFolder) params.set("folder", selectedFolder);
    if (search) params.set("search", search);
    fetch(`/api/admin/storage/files?${params}`)
      .then((r) => r.json())
      .then((d) => { setFiles(d.files || []); setFolders(d.folders || []); })
      .catch(() => toast.error("Failed to load files"))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadFiles(); }, [selectedFolder]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    const input = fileInputRef.current;
    if (!input?.files?.length) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", input.files[0]);
      const descEl = document.getElementById("file-desc") as HTMLInputElement;
      if (descEl?.value) formData.append("description", descEl.value);
      const folderEl = document.getElementById("file-folder") as HTMLInputElement;
      if (folderEl?.value) formData.append("folder", folderEl.value);
      const res = await fetch("/api/admin/storage/files", { method: "POST", body: formData });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      toast.success("File uploaded");
      setShowUpload(false);
      if (input) input.value = "";
      loadFiles();
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this file?")) return;
    try {
      const res = await fetch(`/api/admin/storage/files?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("File deleted");
      loadFiles();
    } catch { toast.error("Delete failed"); }
  }

  const filtered = files.filter((f) =>
    !search || f.fileName.toLowerCase().includes(search.toLowerCase())
  );

  const totalSize = files.reduce((s, f) => s + (f.fileSize || 0), 0);

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">File Library</h1>
            <p className="text-muted-foreground">Upload, browse, and download workspace files</p>
          </div>
          <Button size="sm" onClick={() => setShowUpload(!showUpload)}>
            {showUpload ? <X className="mr-1 h-4 w-4" /> : <Upload className="mr-1 h-4 w-4" />}
            {showUpload ? "Cancel" : "Upload"}
          </Button>
        </div>

        {showUpload && (
          <BentoCard colSpan={4}>
            <form onSubmit={handleUpload} className="space-y-3">
              <div>
                <label className="text-sm font-medium mb-1 block">Select File</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border file:border-input file:text-sm file:bg-muted file:cursor-pointer"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium mb-1 block" htmlFor="file-desc">Description</label>
                  <Input id="file-desc" placeholder="Optional description" />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block" htmlFor="file-folder">Folder</label>
                  <Input id="file-folder" placeholder="e.g. Contracts, Reports" list="folder-list" />
                  <datalist id="folder-list">
                    {folders.map((f) => <option key={f} value={f} />)}
                  </datalist>
                </div>
              </div>
              <Button type="submit" disabled={uploading}>
                {uploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Upload
              </Button>
            </form>
          </BentoCard>
        )}

        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search files..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="text-sm text-muted-foreground">
            {filtered.length} files · {formatSize(totalSize)}
          </span>
        </div>

        {folders.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant={selectedFolder === null ? "secondary" : "outline"}
              size="sm"
              onClick={() => setSelectedFolder(null)}
            >
              <FolderOpen className="h-4 w-4 mr-1" /> All
            </Button>
            {folders.map((f) => (
              <Button
                key={f}
                variant={selectedFolder === f ? "secondary" : "outline"}
                size="sm"
                onClick={() => setSelectedFolder(f)}
              >
                <FolderOpen className="h-4 w-4 mr-1" /> {f}
              </Button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <BentoCard colSpan={4}>
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
              <Upload className="h-12 w-12" />
              <p className="text-lg font-medium">No files yet</p>
              <p className="text-sm">Upload your first file to get started</p>
            </div>
          </BentoCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((file) => (
              <div key={file.id} className="rounded-lg border bg-card p-4 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-3">
                  {fileIcon(file.fileType)}
                  <div className="flex items-center gap-1">
                    <a
                      href={file.fileUrl}
                      download={file.fileName}
                      className="text-muted-foreground hover:text-foreground p-1"
                      title="Download"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      onClick={() => handleDelete(file.id)}
                      className="text-muted-foreground hover:text-destructive p-1"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="font-medium text-sm truncate" title={file.fileName}>{file.fileName}</p>
                <p className="text-xs text-muted-foreground mt-1">{formatSize(file.fileSize)}</p>
                {file.description && (
                  <p className="text-xs text-muted-foreground mt-1 truncate">{file.description}</p>
                )}
                <div className="flex items-center gap-2 mt-2">
                  {file.folder && <Badge variant="outline" className="text-[10px]">{file.folder}</Badge>}
                  <span className="text-[10px] text-muted-foreground ml-auto">
                    {new Date(file.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
