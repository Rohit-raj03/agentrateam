import React, { useState, useEffect, useCallback, useRef } from "react";
import { FolderGrid } from "../../features/files/components/FolderGrid.jsx";
import { RecentFilesTable } from "../../features/files/components/RecentFilesTable.jsx";
import { FileStorageOverview } from "../../features/files/components/FileStorageOverview.jsx";
import { Upload, Plus, FolderPlus } from "lucide-react";
import { Button } from "../../shared/components/ui/Button.jsx";
import { Modal } from "../../shared/components/ui/Modal.jsx";
import { fileService } from "../../features/files/services/file.service.js";
import { showToast } from "../../shared/utils/toast.js";

/**
 * Presentation Layer: FilesPage
 * Layer: pages/files/
 * Responsibility: Server-synced workspace folders, file repository, storage quota usage, and live cloud uploads.
 */
export const FilesPage = () => {
  const headerFileInputRef = useRef(null);

  const [selectedFolder, setSelectedFolder] = useState(null);
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [storage, setStorage] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  const fetchFilesData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fileService.getFiles();
      setFolders(Array.isArray(res?.folders) ? res.folders : []);
      setFiles(Array.isArray(res?.files) ? res.files : []);
      setStorage(res?.storage || null);
    } catch (err) {
      showToast.error(err, "Could not load workspace files from server.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFilesData();
  }, [fetchFilesData]);

  const handleUploadFiles = async (selectedFiles) => {
    if (!selectedFiles || selectedFiles.length === 0) return;
    const fileList = Array.from(selectedFiles);

    setIsUploading(true);
    setUploadProgress(0);

    const formData = new FormData();
    fileList.forEach((file) => formData.append("files", file));
    if (selectedFolder) {
      formData.append("folder", selectedFolder);
    }

    try {
      const res = await fileService.uploadFiles(formData, {
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            setUploadProgress(
              Math.round((progressEvent.loaded * 100) / progressEvent.total)
            );
          }
        },
      });
      const uploadedCount = res?.files?.length || fileList.length;
      showToast.success(
        `Uploaded ${uploadedCount} file${uploadedCount === 1 ? "" : "s"} successfully!`
      );
      await fetchFilesData();
    } catch (err) {
      showToast.error(err, "Could not upload file(s). Please try again.");
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed || isCreatingFolder) {
      showToast.error("Please enter a folder name.");
      return;
    }

    setIsCreatingFolder(true);
    try {
      await fileService.createFolder(trimmed);
      setSelectedFolder(trimmed);
      setNewFolderName("");
      setIsNewFolderOpen(false);
      showToast.success(`Folder "${trimmed}" saved!`);
      await fetchFilesData();
    } catch (err) {
      showToast.error(err, "Failed to create folder.");
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleDeleteFile = async (fileId) => {
    try {
      await fileService.deleteFile(fileId);
      showToast.success("File deleted.");
      await fetchFilesData();
    } catch (err) {
      showToast.error(err, "Failed to delete file.");
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <input
        type="file"
        ref={headerFileInputRef}
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleUploadFiles(e.target.files);
            e.target.value = "";
          }
        }}
        className="hidden"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Project Files &amp; Assets
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            Manage deliverables, design assets, and documentation synced with the server
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setIsNewFolderOpen(true)}
            className="rounded-full flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <Plus size={15} />
            <span>New Folder</span>
          </Button>

          <Button
            type="button"
            onClick={() => headerFileInputRef.current?.click()}
            disabled={isUploading}
            className="rounded-full bg-linear-to-r from-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-200 flex items-center gap-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Upload size={15} />
            <span>{isUploading ? "Uploading..." : "Upload File"}</span>
          </Button>
        </div>
      </div>

      <FolderGrid
        selectedFolder={selectedFolder}
        onSelectFolder={setSelectedFolder}
        folders={folders}
        isLoading={isLoading}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <RecentFilesTable
            files={files}
            selectedFolder={selectedFolder}
            onClearFilter={() => setSelectedFolder(null)}
            onDeleteFile={handleDeleteFile}
            isLoading={isLoading}
          />
        </div>
        <div>
          <FileStorageOverview
            onUploadFiles={handleUploadFiles}
            isUploading={isUploading}
            uploadProgress={uploadProgress}
            storage={storage}
          />
        </div>
      </div>

      <Modal
        isOpen={isNewFolderOpen}
        onClose={() => setIsNewFolderOpen(false)}
        title="Create New Folder"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateFolder} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="new-folder-name"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700"
            >
              Folder Name <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <FolderPlus
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                id="new-folder-name"
                type="text"
                autoFocus
                placeholder="e.g. Q4 Marketing Deliverables"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary shadow-2xs placeholder-slate-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsNewFolderOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isCreatingFolder} className="text-xs">
              {isCreatingFolder ? "Creating..." : "Create Folder"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default FilesPage;
