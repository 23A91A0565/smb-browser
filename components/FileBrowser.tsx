"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileArchive, FolderOpen, Trash2, UploadCloud } from "lucide-react";
import { joinBrowserPath, sanitizeTestIdSegment } from "@/lib/client-path";

type FileEntry = {
  name: string;
  type: "file" | "directory";
  size: number;
  lastModified: string;
};

type Resource<T> = {
  read: () => T;
};

const listCache = new Map<string, FileEntry[]>();
const resourceCache = new Map<string, Resource<FileEntry[]>>();

async function fetchDirectory(path: string): Promise<FileEntry[]> {
  const response = await fetch(`/api/smb/list?path=${encodeURIComponent(path)}`);
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || "Failed to load directory.");
  }

  const data = (await response.json()) as FileEntry[];
  listCache.set(path, data);
  return data;
}

function getDirectoryResource(path: string): Resource<FileEntry[]> {
  const existing = resourceCache.get(path);
  if (existing) {
    return existing;
  }

  let status: "pending" | "resolved" | "rejected" = "pending";
  let result: FileEntry[] = [];
  let error: Error | null = null;

  const promise = fetchDirectory(path)
    .then((data) => {
      status = "resolved";
      result = data;
    })
    .catch((err: Error) => {
      status = "rejected";
      error = err;
    });

  const resource: Resource<FileEntry[]> = {
    read() {
      if (status === "pending") {
        throw promise;
      }
      if (status === "rejected") {
        throw error;
      }
      return result;
    },
  };

  resourceCache.set(path, resource);
  return resource;
}

function formatSize(value: number): string {
  if (value < 1024) {
    return `${value} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function guessPreviewKind(name: string): "image" | "text" | "other" {
  const lower = name.toLowerCase();
  if (/\.(png|jpg|jpeg|gif|webp|bmp|svg)$/.test(lower)) {
    return "image";
  }
  if (/\.(txt|md|json|xml|csv|log|js|ts|tsx|jsx|css|html)$/.test(lower)) {
    return "text";
  }
  return "other";
}

function Breadcrumbs({
  currentPath,
  onNavigate,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
}): React.JSX.Element {
  const segments = currentPath.split("/").filter(Boolean);
  const links = ["root", ...segments];

  return (
    <div
      data-test-id="breadcrumb-bar"
      className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm"
    >
      {links.map((segment, index) => {
        const isLast = index === links.length - 1;
        const targetPath = index === 0 ? "/" : `/${segments.slice(0, index).join("/")}`;
        const idSegment = sanitizeTestIdSegment(segment);

        if (isLast) {
          return (
            <span key={`${segment}-${index}`} className="font-semibold text-slate-700">
              {segment}
            </span>
          );
        }

        return (
          <button
            key={`${segment}-${index}`}
            type="button"
            className="font-medium text-sky-700 hover:text-sky-500"
            onClick={() => onNavigate(targetPath)}
            data-test-id={`breadcrumb-link-${idSegment}`}
          >
            {segment}
          </button>
        );
      })}
    </div>
  );
}

function TreeFolderChildren({
  path,
  onOpenDirectory,
}: {
  path: string;
  onOpenDirectory: (path: string) => void;
}): React.JSX.Element {
  const entries = getDirectoryResource(path).read();
  const folderName = path === "/" ? "root" : path.split("/").filter(Boolean).at(-1) || "root";

  return (
    <div data-test-id={`tree-children-${folderName}`} className="ml-4 border-l border-slate-200 pl-3">
      {entries
        .filter((entry) => entry.type === "directory")
        .map((entry) => (
          <TreeFolderNode key={`${path}-${entry.name}`} entry={entry} parentPath={path} onOpenDirectory={onOpenDirectory} />
        ))}
    </div>
  );
}

function TreeFolderNode({
  entry,
  parentPath,
  onOpenDirectory,
}: {
  entry: FileEntry;
  parentPath: string;
  onOpenDirectory: (path: string) => void;
}): React.JSX.Element {
  const [isExpanded, setIsExpanded] = useState(false);
  const fullPath = joinBrowserPath(parentPath, entry.name);

  return (
    <div className="py-1">
      <button
        type="button"
        className="rounded px-2 py-1 text-left text-sm text-slate-700 hover:bg-slate-100"
        data-test-id={`tree-folder-node-${entry.name}`}
        onClick={() => {
          setIsExpanded((previous) => !previous);
          onOpenDirectory(fullPath);
        }}
      >
        <FolderOpen className="mr-1 inline h-4 w-4" />
        {entry.name}
      </button>

      {isExpanded ? (
        <Suspense
          fallback={
            <p className="ml-3 text-xs text-slate-500" data-test-id={`tree-loading-${entry.name}`}>
              Loading...
            </p>
          }
        >
          <TreeFolderChildren path={fullPath} onOpenDirectory={onOpenDirectory} />
        </Suspense>
      ) : null}
    </div>
  );
}

export default function FileBrowser(): React.JSX.Element {
  const [currentPath, setCurrentPath] = useState("/");
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailsPath, setDetailsPath] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const loadPath = useCallback(async (path: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const cached = listCache.get(path);
      if (cached) {
        setEntries(cached);
      } else {
        setEntries(await fetchDirectory(path));
      }
      setCurrentPath(path);
      setSelected(new Set());
      setDetailsPath(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load directory.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPath("/");
  }, [loadPath]);

  const selectedEntries = useMemo(
    () => entries.filter((entry) => selected.has(joinBrowserPath(currentPath, entry.name))),
    [entries, selected, currentPath]
  );

  const selectedDetail = useMemo(() => {
    if (!detailsPath) {
      return null;
    }
    return entries.find((entry) => joinBrowserPath(currentPath, entry.name) === detailsPath) || null;
  }, [detailsPath, entries, currentPath]);

  const toggleSelection = (filePath: string): void => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(filePath)) {
        next.delete(filePath);
      } else {
        next.add(filePath);
      }
      return next;
    });
  };

  const runUpload = async (file: File): Promise<void> => {
    setIsUploading(true);
    setUploadProgress(0);
    setError(null);

    await new Promise<void>((resolve, reject) => {
      const formData = new FormData();
      formData.append("file", file);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api/smb/upload?path=${encodeURIComponent(currentPath)}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          setUploadProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
          return;
        }

        try {
          const payload = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(payload.error || "Upload failed."));
        } catch {
          reject(new Error("Upload failed."));
        }
      };

      xhr.onerror = () => reject(new Error("Network error while uploading."));
      xhr.send(formData);
    });

    listCache.delete(currentPath);
    resourceCache.delete(currentPath);
    await loadPath(currentPath);
    setIsUploading(false);
    setUploadProgress(0);
  };

  const handleUploadInput = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      await runUpload(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
      setIsUploading(false);
    }
  };

  const downloadSingle = (): void => {
    const file = selectedEntries.find((entry) => entry.type === "file");
    if (!file) {
      setError("Select a file to download.");
      return;
    }
    const filePath = joinBrowserPath(currentPath, file.name);
    window.open(`/api/smb/download?path=${encodeURIComponent(filePath)}`, "_blank", "noopener,noreferrer");
  };

  const downloadZip = async (): Promise<void> => {
    if (selectedEntries.length === 0) {
      setError("Select one or more files first.");
      return;
    }

    const filePaths = selectedEntries.map((entry) => joinBrowserPath(currentPath, entry.name));
    const response = await fetch("/api/smb/download-zip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths: filePaths }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      setError(payload.error || "ZIP creation failed.");
      return;
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "archive.zip";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const deleteSelected = async (): Promise<void> => {
    if (selectedEntries.length === 0) {
      setError("Select files to delete.");
      return;
    }

    for (const entry of selectedEntries) {
      const filePath = joinBrowserPath(currentPath, entry.name);
      const response = await fetch(`/api/smb/delete?path=${encodeURIComponent(filePath)}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setError(payload.error || `Failed to delete ${entry.name}.`);
        return;
      }
    }

    listCache.delete(currentPath);
    resourceCache.delete(currentPath);
    await loadPath(currentPath);
  };

  return (
    <div
      data-test-id="file-browser-container"
      className="min-h-screen bg-gradient-to-b from-amber-50 via-white to-cyan-50 p-4 font-[IBM_Plex_Sans,Segoe_UI,sans-serif] text-slate-900 md:p-8"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 lg:grid-cols-[280px_1fr_320px]">
        <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Folders</h2>
          <Suspense fallback={<p className="text-sm text-slate-500">Loading root tree...</p>}>
            <TreeFolderChildren path="/" onOpenDirectory={(path) => void loadPath(path)} />
          </Suspense>
        </aside>

        <main className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <Breadcrumbs currentPath={currentPath} onNavigate={(path) => void loadPath(path)} />

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadSingle}
              className="inline-flex items-center gap-1 rounded bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-500"
            >
              <Download className="h-4 w-4" /> Download
            </button>
            <button
              type="button"
              onClick={() => void downloadZip()}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              <FileArchive className="h-4 w-4" /> Download ZIP
            </button>
            <button
              type="button"
              onClick={() => void deleteSelected()}
              className="inline-flex items-center gap-1 rounded bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-500"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </div>

          <label className="mb-4 block rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            <div className="mb-1 inline-flex items-center gap-1 font-semibold text-slate-700">
              <UploadCloud className="h-4 w-4" /> Upload file
            </div>
            <p>Click to choose a file for upload.</p>
            <input className="mt-2" type="file" onChange={(event) => void handleUploadInput(event)} />
            {isUploading ? (
              <p className="mt-2 text-xs font-semibold text-slate-700">Uploading... {uploadProgress}%</p>
            ) : null}
          </label>

          {error ? <p className="mb-3 rounded bg-rose-50 p-2 text-sm text-rose-700">{error}</p> : null}

          {isLoading ? (
            <p className="text-sm text-slate-500">Loading directory...</p>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2">Pick</th>
                  <th className="py-2">Name</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Size</th>
                  <th className="py-2">Modified</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const filePath = joinBrowserPath(currentPath, entry.name);
                  const isChecked = selected.has(filePath);

                  return (
                    <tr key={filePath} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2">
                        <input type="checkbox" checked={isChecked} onChange={() => toggleSelection(filePath)} />
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          className="text-left font-medium text-slate-800 hover:text-sky-700"
                          onClick={() => {
                            setDetailsPath(filePath);
                            if (entry.type === "directory") {
                              void loadPath(filePath);
                            }
                          }}
                        >
                          {entry.name}
                        </button>
                      </td>
                      <td className="py-2">{entry.type}</td>
                      <td className="py-2">{entry.type === "directory" ? "-" : formatSize(entry.size)}</td>
                      <td className="py-2">{new Date(entry.lastModified).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </main>

        <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">Details</h2>
          {selectedDetail ? (
            <div className="space-y-3 text-sm">
              <p><span className="font-semibold">Name:</span> {selectedDetail.name}</p>
              <p><span className="font-semibold">Type:</span> {selectedDetail.type}</p>
              <p><span className="font-semibold">Size:</span> {formatSize(selectedDetail.size)}</p>
              <p><span className="font-semibold">Last Modified:</span> {new Date(selectedDetail.lastModified).toLocaleString()}</p>

              {selectedDetail.type === "file" ? (
                <div className="rounded border border-slate-200 p-2">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Preview</p>
                  {guessPreviewKind(selectedDetail.name) === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/smb/preview?path=${encodeURIComponent(joinBrowserPath(currentPath, selectedDetail.name))}`}
                      alt={selectedDetail.name}
                      className="max-h-64 w-full rounded object-contain"
                    />
                  ) : guessPreviewKind(selectedDetail.name) === "text" ? (
                    <iframe
                      title="text-preview"
                      src={`/api/smb/preview?path=${encodeURIComponent(joinBrowserPath(currentPath, selectedDetail.name))}`}
                      className="h-64 w-full rounded border border-slate-200"
                    />
                  ) : (
                    <p className="text-xs text-slate-500">Preview available for text and image files.</p>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Select an item to inspect details.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
