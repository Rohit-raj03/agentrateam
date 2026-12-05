import { useState, useRef, useCallback, useEffect } from "react";
import { fileService } from "../services/file.service.js";
import {
  validateWorkspaceClientFile,
  MAX_WORKSPACE_FILE_SIZE_BYTES,
} from "../utils/fileHelpers.js";
import { showToast } from "../../../shared/utils/toast.js";

const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB chunks for large/resumable uploads
const DIRECT_UPLOAD_THRESHOLD_BYTES = 20 * 1024 * 1024; // Use direct ImageKit up to 20MB, chunked above

export function useFileUploader({ onUploadSuccess, maxFileSizeBytes = MAX_WORKSPACE_FILE_SIZE_BYTES } = {}) {
  const [uploadQueue, setUploadQueue] = useState([]);
  const [duplicatePrompt, setDuplicatePrompt] = useState(null); // { files, duplicates, projectId, folderId }
  const controllersRef = useRef(new Map());

  useEffect(() => {
    const map = controllersRef.current;
    return () => {
      map.forEach((ctrl) => {
        try {
          ctrl.abort();
        } catch {
          // ignore
        }
      });
      map.clear();
    };
  }, []);

  const updateItem = useCallback((id, patch) => {
    setUploadQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }, []);

  const executeSingleUpload = useCallback(
    async (item, duplicatePolicy = "keep_both") => {
      const { id, file, projectId, folderId, targetFileId, changeNote } = item;
      controllersRef.current.get(id)?.abort();
      const abortController = new AbortController();
      controllersRef.current.set(id, abortController);

      updateItem(id, {
        status: "uploading",
        progress: 2,
        error: null,
        duplicatePolicy,
      });

      const onUploadProgress = (evt) => {
        if (evt?.total) {
          const pct = Math.min(95, Math.round((evt.loaded * 100) / evt.total));
          updateItem(id, { progress: Math.max(2, pct) });
        }
      };

      try {
        const useChunked = file.size > DIRECT_UPLOAD_THRESHOLD_BYTES;
        const totalChunks = useChunked ? Math.ceil(file.size / CHUNK_SIZE_BYTES) : 1;

        // 1. Initialize server-authorized upload session
        const initRes = await fileService.initUpload({
          fileName: file.name,
          sizeBytes: file.size,
          mimeType: file.type || "application/octet-stream",
          projectId: projectId || null,
          folderId: folderId || null,
          targetFileId: targetFileId || null,
          duplicatePolicy,
          changeNote: changeNote || "",
          mode: useChunked ? "chunked" : "direct",
          totalChunks,
        });

        if (abortController.signal.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }

        if (initRes.mode === "direct" && initRes.imagekitAuth && !useChunked) {
          try {
            const ikRes = await fileService.uploadDirectToImageKit(
              initRes.imagekitAuth,
              file,
              initRes.uniqueFileName,
              initRes.storageFolderPath,
              { onUploadProgress, signal: abortController.signal }
            );

            updateItem(id, { progress: 98 });
            const completeRes = await fileService.completeDirectUpload({
              sessionToken: initRes.sessionToken,
              fileId: ikRes.fileId,
              url: ikRes.url,
              size: ikRes.size || file.size,
              filePath: ikRes.filePath,
              thumbnailUrl: ikRes.thumbnailUrl,
            });

            if (completeRes?.skipped) {
              updateItem(id, { status: "skipped", progress: 100, error: "Skipped duplicate" });
            } else {
              updateItem(id, { status: "completed", progress: 100 });
            }
            onUploadSuccess?.(completeRes?.file);
            return;
          } catch (directErr) {
            if (
              directErr.name === "AbortError" ||
              directErr.name === "CanceledError" ||
              directErr.code === "ERR_CANCELED"
            ) {
              throw directErr;
            }
            // Fallback seamlessly to disk-streamed backend upload if direct CORS/network blocked
            console.warn("Direct ImageKit upload failed, falling back to backend stream:", directErr.message);
          }
        }

        // 2. Chunked upload path (or SVG / large video / fallback)
        if (initRes.mode === "chunked") {
          for (let idx = 0; idx < totalChunks; idx++) {
            if (abortController.signal.aborted) {
              throw new DOMException("Aborted", "AbortError");
            }
            const start = idx * CHUNK_SIZE_BYTES;
            const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
            const slice = file.slice(start, end);

            await fileService.uploadChunk(initRes.sessionToken, idx, slice, {
              signal: abortController.signal,
            });

            const pct = Math.min(95, Math.round(((idx + 1) / totalChunks) * 95));
            updateItem(id, { progress: pct });
          }

          updateItem(id, { progress: 98 });
          const finalRes = await fileService.completeChunkedUpload(initRes.sessionToken);
          if (finalRes?.skipped) {
            updateItem(id, { status: "skipped", progress: 100, error: "Skipped duplicate" });
          } else {
            updateItem(id, { status: "completed", progress: 100 });
          }
          onUploadSuccess?.(finalRes?.file);
          return;
        }

        // 3. Standard disk-streamed multipart fallback
        const formData = new FormData();
        formData.append("files", file);
        if (projectId) formData.append("projectId", projectId);
        if (folderId) formData.append("folderId", folderId);
        formData.append("duplicatePolicy", duplicatePolicy);
        if (changeNote) formData.append("changeNote", changeNote);

        const mpRes = await fileService.uploadFiles(formData, {
          onUploadProgress,
          signal: abortController.signal,
        });

        if (mpRes?.skippedFiles?.length > 0 && (!mpRes.files || mpRes.files.length === 0)) {
          updateItem(id, { status: "skipped", progress: 100, error: "Skipped duplicate" });
        } else {
          updateItem(id, { status: "completed", progress: 100 });
        }
        onUploadSuccess?.(mpRes?.files?.[0]);
      } catch (err) {
        if (
          err.name === "AbortError" ||
          err.name === "CanceledError" ||
          err.code === "ERR_CANCELED"
        ) {
          updateItem(id, { status: "canceled", progress: 0, error: "Canceled" });
          return;
        }
        const message = err?.message || "Upload failed";
        updateItem(id, { status: "failed", progress: 0, error: message });
        showToast.error(message);
      } finally {
        controllersRef.current.delete(id);
      }
    },
    [onUploadSuccess, updateItem]
  );

  const enqueueFiles = useCallback(
    (selectedFiles, { projectId = null, folderId = null, existingFiles = [], duplicatePolicy = null } = {}) => {
      if (!selectedFiles || selectedFiles.length === 0) return;
      const filesArr = Array.from(selectedFiles);
      const validFiles = [];
      const errors = [];

      for (const file of filesArr) {
        const err = validateWorkspaceClientFile(file, maxFileSizeBytes);
        if (err) {
          errors.push(err);
        } else {
          validFiles.push(file);
        }
      }

      if (errors.length > 0) {
        showToast.error(errors[0]);
      }
      if (validFiles.length === 0) return;

      const existingNames = new Set(
        (existingFiles || []).map((f) => String(f.name || "").toLowerCase())
      );
      const duplicates = validFiles.filter((f) =>
        existingNames.has(f.name.toLowerCase())
      );

      if (duplicates.length > 0 && !duplicatePolicy) {
        setDuplicatePrompt({
          files: validFiles,
          duplicates: duplicates.map((d) => d.name),
          projectId,
          folderId,
        });
        return;
      }

      const resolvedPolicy = duplicatePolicy || "keep_both";
      const newItems = validFiles.map((file) => ({
        id: `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        size: file.size,
        projectId,
        folderId,
        progress: 0,
        status: "pending",
        error: null,
        duplicatePolicy: resolvedPolicy,
      }));

      setUploadQueue((prev) => [...newItems, ...prev]);
      newItems.forEach((entry) => {
        executeSingleUpload(entry, resolvedPolicy);
      });
    },
    [executeSingleUpload, maxFileSizeBytes]
  );

  const resolveDuplicatePrompt = useCallback(
    (policy) => {
      if (!duplicatePrompt) return;
      const { files, projectId, folderId } = duplicatePrompt;
      setDuplicatePrompt(null);
      if (policy === "cancel") return;
      enqueueFiles(files, {
        projectId,
        folderId,
        existingFiles: [],
        duplicatePolicy: policy,
      });
    },
    [duplicatePrompt, enqueueFiles]
  );

  const cancelUpload = useCallback((id) => {
    const ctrl = controllersRef.current.get(id);
    if (ctrl) {
      ctrl.abort();
      controllersRef.current.delete(id);
    }
    setUploadQueue((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const retryUpload = useCallback(
    (id) => {
      const target = uploadQueue.find((item) => item.id === id);
      if (!target) return;
      executeSingleUpload(target, target.duplicatePolicy || "keep_both");
    },
    [uploadQueue, executeSingleUpload]
  );

  const clearCompletedUploads = useCallback(() => {
    setUploadQueue((prev) =>
      prev.filter((item) => item.status === "uploading" || item.status === "pending")
    );
  }, []);

  return {
    uploadQueue,
    duplicatePrompt,
    enqueueFiles,
    resolveDuplicatePrompt,
    cancelUpload,
    retryUpload,
    clearCompletedUploads,
    isUploadingAny: uploadQueue.some(
      (i) => i.status === "uploading" || i.status === "pending"
    ),
  };
}

export default useFileUploader;
