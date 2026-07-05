"use client";

import { useState, useEffect } from "react";
import { BentoCard } from "@/components/shared/bento-grid";
import { getClientToken } from "../layout";
import { Loader2, File, Download, FileText, FileImage, FileArchive, FileSpreadsheet, Eye } from "lucide-react";
import { toast } from "sonner";

export default function ClientFilesPage() {
  const [files, setFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getClientToken();
    fetch("/api/client/files", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.json())
      .then(setFiles)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function getFileIcon(type: string) {
    if (type.startsWith("image")) return <FileImage className="h-5 w-5 text-blue-500" />;
    if (type.includes("pdf")) return <FileText className="h-5 w-5 text-red-500" />;
    if (type.includes("spreadsheet") || type.includes("excel") || type.includes("csv")) return <FileSpreadsheet className="h-5 w-5 text-emerald-500" />;
    if (type.includes("zip") || type.includes("archive")) return <FileArchive className="h-5 w-5 text-amber-500" />;
    return <File className="h-5 w-5 text-muted-foreground" />;
  }

  function formatSize(bytes?: number) {
    if (!bytes) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function handleDownload(file: any) {
    window.open(file.fileUrl, "_blank");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Shared Files</h1>
        <p className="text-muted-foreground">Files shared with you by the business</p>
      </div>

      <BentoCard>
        {files.length === 0 ? (
          <div className="text-center py-12 text-sm text-muted-foreground">
            <File className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
            <p>No files shared yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {files.map((file) => (
              <div key={file.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
                {getFileIcon(file.fileType)}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{file.fileName}</p>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                    <span>{formatSize(file.fileSize)}</span>
                    {file.uploadedByUser && (
                      <span>by {file.uploadedByUser.firstName} {file.uploadedByUser.lastName}</span>
                    )}
                    <span>{new Date(file.createdAt).toLocaleDateString()}</span>
                  </div>
                  {file.description && (
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{file.description}</p>
                  )}
                </div>
                <button
                  onClick={() => handleDownload(file)}
                  className="p-2 rounded-lg hover:bg-muted transition-colors"
                  title="Download"
                >
                  <Download className="h-4 w-4 text-muted-foreground" />
                </button>
              </div>
            ))}
          </div>
        )}
      </BentoCard>
    </div>
  );
}
