import axios from "axios";
import { apiClient } from "../../../shared/api/apiClient.js";
import { env } from "../../../config/env.js";
import { store } from "../../../app/store.js";

/**
 * Resolves a backend-relative /api/... URL to a full origin URL.
 */
export const resolveBackendApiUrl = (relativePath = "") => {
  if (!relativePath) return "";
  if (/^https?:\/\//i.test(relativePath)) return relativePath;
  const baseOrigin = env.API_BASE_URL.replace(/\/api\/?$/, "");
  const cleanPath = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  return `${baseOrigin}${cleanPath}`;
};

export const fileService = {
  // Listing, search, storage & activity
  getFiles: (params = {}) => apiClient.get("/files", params),
  searchFiles: (params = {}) => apiClient.get("/files/search", params),
  getStorageSummary: () => apiClient.get("/files/storage"),
  getWorkspaceActivity: (params = {}) => apiClient.get("/files/activity", params),

  // Upload flows
  initUpload: (payload) => apiClient.post("/files/upload/init", payload),
  completeDirectUpload: (payload) => apiClient.post("/files/upload/complete", payload),
  uploadDirectToImageKit: async (imagekitAuth, file, uniqueFileName, folderPath, config = {}) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("fileName", uniqueFileName);
    formData.append("folder", folderPath);
    formData.append("publicKey", imagekitAuth.publicKey);
    formData.append("signature", imagekitAuth.signature);
    formData.append("expire", String(imagekitAuth.expire));
    formData.append("token", imagekitAuth.token);
    formData.append("useUniqueFileName", "false");

    const response = await axios.post(
      "https://upload.imagekit.io/api/v1/files/upload",
      formData,
      {
        onUploadProgress: config.onUploadProgress,
        signal: config.signal,
      }
    );
    return response.data;
  },
  uploadChunk: (sessionToken, chunkIndex, chunkBlob, config = {}) => {
    const fd = new FormData();
    fd.append("chunk", chunkBlob, `chunk_${chunkIndex}`);
    fd.append("chunkIndex", String(chunkIndex));
    return apiClient.post(`/files/upload/chunk/${sessionToken}`, fd, config);
  },
  completeChunkedUpload: (sessionToken) =>
    apiClient.post(`/files/upload/chunk/${sessionToken}/complete`),
  uploadFiles: (formData, config = {}) =>
    apiClient.post("/files/upload", formData, config),

  // Single file operations
  getFileDetails: (id) => apiClient.get(`/files/${id}`),
  previewFile: (id, version = null) =>
    apiClient.get(`/files/${id}/preview`, version ? { version } : undefined),
  fetchAuthorizedStreamBuffer: async (relativePath, signal) => {
    const url = resolveBackendApiUrl(relativePath);
    const token = store.getState()?.auth?.token;
    const response = await fetch(url, {
      method: "GET",
      credentials: "include",
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error(`Failed to load file stream (HTTP ${response.status})`);
    }
    return response.arrayBuffer();
  },
  renameFile: (id, name) => apiClient.patch(`/files/${id}/rename`, { name }),
  moveFile: (id, targetFolderId) =>
    apiClient.patch(`/files/${id}/move`, { targetFolderId }),
  deleteFile: (id, reason = "") =>
    apiClient.delete(`/files/${id}`, reason ? { reason } : undefined),
  restoreFile: (id) => apiClient.post(`/files/${id}/restore`),
  permanentlyDeleteFile: (id) => apiClient.delete(`/files/${id}/permanent`),
  toggleStarFile: (id) => apiClient.post(`/files/${id}/star`),

  // Versioning
  getFileVersions: (id) => apiClient.get(`/files/${id}/versions`),
  uploadFileVersion: (id, formData, config = {}) =>
    apiClient.post(`/files/${id}/versions`, formData, config),
  restoreFileVersion: (id, versionId) =>
    apiClient.post(`/files/${id}/versions/${versionId}/restore`),

  // File permissions & activity
  getFilePermissions: (id) => apiClient.get(`/files/${id}/permissions`),
  updateFilePermissions: (id, payload) =>
    apiClient.patch(`/files/${id}/permissions`, payload),
  getFileActivity: (id) => apiClient.get(`/files/${id}/activity`),

  // Folder operations
  createFolder: (nameOrPayload) => {
    const payload =
      typeof nameOrPayload === "string" ? { name: nameOrPayload } : nameOrPayload;
    return apiClient.post("/files/folders", payload);
  },
  getFolderTree: (params = {}) => apiClient.get("/files/folders/tree", params),
  getFolderDetails: (folderId) => apiClient.get(`/files/folders/${folderId}`),
  renameFolder: (folderId, name) =>
    apiClient.patch(`/files/folders/${folderId}/rename`, { name }),
  moveFolder: (folderId, targetParentFolderId) =>
    apiClient.patch(`/files/folders/${folderId}/move`, { targetParentFolderId }),
  deleteFolder: (folderId, reason = "") =>
    apiClient.delete(`/files/folders/${folderId}`, reason ? { reason } : undefined),
  restoreFolder: (folderId) => apiClient.post(`/files/folders/${folderId}/restore`),
  permanentlyDeleteFolder: (folderId) =>
    apiClient.delete(`/files/folders/${folderId}/permanent`),
  toggleStarFolder: (folderId) => apiClient.post(`/files/folders/${folderId}/star`),
  getFolderPermissions: (folderId) =>
    apiClient.get(`/files/folders/${folderId}/permissions`),
  updateFolderPermissions: (folderId, payload) =>
    apiClient.patch(`/files/folders/${folderId}/permissions`, payload),
  getFolderActivity: (folderId) =>
    apiClient.get(`/files/folders/${folderId}/activity`),

  // Bulk
  bulkAction: (payload) => apiClient.post("/files/bulk", payload),
};

export default fileService;
