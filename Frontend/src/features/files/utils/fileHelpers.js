import {
  FileText,
  FileSpreadsheet,
  Presentation,
  FileImage,
  Video,
  FileArchive,
  FileCode,
  File as GenericFileIcon,
} from "lucide-react";
import { resolveBackendApiUrl } from "../services/file.service.js";
import { store } from "../../../app/store.js";

export const MAX_WORKSPACE_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const WORKSPACE_ALLOWED_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "txt",
  "rtf",
  "xls",
  "xlsx",
  "csv",
  "ppt",
  "pptx",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "svg",
  "mp4",
  "webm",
  "mov",
  "zip",
];

export const FILE_ACCEPT_STRING =
  ".pdf,.doc,.docx,.txt,.rtf,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif,.svg,.mp4,.webm,.mov,.zip";

export const FILE_TYPE_FILTERS = [
  { id: "all", label: "All Types" },
  { id: "documents", label: "Documents" },
  { id: "spreadsheets", label: "Spreadsheets" },
  { id: "presentations", label: "Presentations" },
  { id: "images", label: "Images" },
  { id: "videos", label: "Videos" },
  { id: "archives", label: "Archives" },
];

export const SORT_OPTIONS = [
  { id: "lastModifiedAt", label: "Last Modified" },
  { id: "name", label: "Name" },
  { id: "createdAt", label: "Date Created" },
  { id: "sizeBytes", label: "File Size" },
  { id: "fileType", label: "File Type" },
];

export const PERMISSION_LABELS = [
  { key: "canView", label: "View & Preview", desc: "Can view file metadata and open in-browser previews" },
  { key: "canDownload", label: "Download", desc: "Can download original files to their device" },
  { key: "canUpload", label: "Upload Files", desc: "Can upload new files into folders" },
  { key: "canCreateFolder", label: "Create Folders", desc: "Can create new folders and subfolders" },
  { key: "canEdit", label: "Edit & Upload Versions", desc: "Can upload new file versions" },
  { key: "canRename", label: "Rename", desc: "Can rename files or folders" },
  { key: "canMove", label: "Move", desc: "Can move items across folders" },
  { key: "canDelete", label: "Delete (Trash)", desc: "Can move files or folders to Trash" },
  { key: "canRestore", label: "Restore", desc: "Can restore items from Trash or older versions" },
  { key: "canShare", label: "Share", desc: "Can share files or folders with teammates" },
  { key: "canManagePermissions", label: "Manage Permissions", desc: "Can modify role overrides and visibility" },
];

export const getExtension = (name = "") => {
  const clean = String(name || "").trim();
  const idx = clean.lastIndexOf(".");
  if (idx <= 0 || idx === clean.length - 1) return "";
  return clean.slice(idx + 1).toLowerCase();
};

export const formatBytes = (bytes = 0) => {
  const num = Number(bytes) || 0;
  if (num <= 0) return "0 B";
  const k = 1024;
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(num) / Math.log(k)));
  return `${parseFloat((num / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1))} ${units[i]}`;
};

export const getFileVisualMeta = (file = {}) => {
  const ext = (file.extension || getExtension(file.name)).toLowerCase();
  const mime = (file.mimeType || file.type || "").toLowerCase();
  const cat = (file.fileType || "").toLowerCase();

  if (cat === "image" || mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext)) {
    return {
      icon: FileImage,
      bg: "bg-indigo-50 text-indigo-600 border-indigo-100",
      badge: ext ? ext.toUpperCase() : "IMG",
      badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
      category: "image",
    };
  }
  if (ext === "pdf" || mime === "application/pdf" || cat === "pdf") {
    return {
      icon: FileText,
      bg: "bg-rose-50 text-rose-600 border-rose-100",
      badge: "PDF",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      category: "pdf",
    };
  }
  if (["xls", "xlsx", "csv"].includes(ext) || cat === "spreadsheet") {
    return {
      icon: FileSpreadsheet,
      bg: "bg-emerald-50 text-emerald-600 border-emerald-100",
      badge: ext ? ext.toUpperCase() : "XLS",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      category: "spreadsheet",
    };
  }
  if (["ppt", "pptx"].includes(ext) || cat === "presentation") {
    return {
      icon: Presentation,
      bg: "bg-amber-50 text-amber-600 border-amber-100",
      badge: ext ? ext.toUpperCase() : "PPT",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      category: "presentation",
    };
  }
  if (["doc", "docx", "rtf"].includes(ext) || cat === "document") {
    return {
      icon: FileText,
      bg: "bg-blue-50 text-blue-600 border-blue-100",
      badge: ext ? ext.toUpperCase() : "DOC",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      category: "document",
    };
  }
  if (["mp4", "webm", "mov"].includes(ext) || mime.startsWith("video/") || cat === "video") {
    return {
      icon: Video,
      bg: "bg-purple-50 text-purple-600 border-purple-100",
      badge: ext ? ext.toUpperCase() : "VID",
      badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
      category: "video",
    };
  }
  if (ext === "zip" || mime.includes("zip") || cat === "archive") {
    return {
      icon: FileArchive,
      bg: "bg-orange-50 text-orange-600 border-orange-100",
      badge: "ZIP",
      badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
      category: "archive",
    };
  }
  if (ext === "txt" || mime === "text/plain" || cat === "text") {
    return {
      icon: FileCode,
      bg: "bg-slate-100 text-slate-600 border-slate-200",
      badge: "TXT",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
      category: "text",
    };
  }
  return {
    icon: GenericFileIcon,
    bg: "bg-slate-100 text-slate-600 border-slate-200",
    badge: ext ? ext.toUpperCase() : "FILE",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    category: "other",
  };
};

export const validateWorkspaceClientFile = (file, maxBytes = MAX_WORKSPACE_FILE_SIZE_BYTES) => {
  const ext = getExtension(file.name);
  if (!ext || !WORKSPACE_ALLOWED_EXTENSIONS.includes(ext)) {
    return `Unsupported file format '.${ext || "unknown"}' for "${file.name}".`;
  }
  if (file.size <= 0) {
    return `File "${file.name}" is empty (0 bytes).`;
  }
  if (file.size > maxBytes) {
    return `"${file.name}" (${formatBytes(file.size)}) exceeds the ${formatBytes(maxBytes)} upload limit.`;
  }
  return null;
};

/**
 * Triggers a secure authenticated download without exposing private storage keys.
 */
export const triggerAuthorizedFileDownload = async (file, explicitDownloadUrl = null) => {
  const id = file.id || file._id;
  if (!id && file.url) {
    window.open(file.url, "_blank", "noopener,noreferrer");
    return;
  }

  const endpoint = explicitDownloadUrl
    ? resolveBackendApiUrl(explicitDownloadUrl)
    : resolveBackendApiUrl(`/api/files/${id}/download`);
  const token = store.getState()?.auth?.token;

  const response = await fetch(endpoint, {
    method: "GET",
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    let msg = "Download failed";
    try {
      const errJson = await response.json();
      if (errJson?.message) msg = errJson.message;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const blob = await response.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = file.name || "download";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
};
