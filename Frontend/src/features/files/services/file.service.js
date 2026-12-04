import { apiClient } from "../../../shared/api/apiClient.js";

/**
 * Service: Workspace Files & Folders API
 * Layer: features/files/services/
 */
export const fileService = {
  getFiles: async () => {
    const res = await apiClient.get("/files");
    return res;
  },

  createFolder: async (name) => {
    const res = await apiClient.post("/files/folders", { name });
    return res;
  },

  uploadFiles: async (formData, config = {}) => {
    const res = await apiClient.post("/files/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      ...config,
    });
    return res;
  },

  deleteFile: async (id) => {
    const res = await apiClient.delete(`/files/${id}`);
    return res;
  },
};

export default fileService;
