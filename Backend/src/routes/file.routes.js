import express from "express";
import multer from "multer";
import os from "node:os";
import {
  getWorkspaceFiles,
  searchWorkspaceFiles,
  getStorageSummary,
  initWorkspaceUpload,
  completeDirectUpload,
  uploadFileChunk,
  completeChunkedUpload,
  uploadWorkspaceFiles,
  getFileDetails,
  renameWorkspaceFile,
  moveWorkspaceFile,
  deleteWorkspaceFile,
  restoreWorkspaceFile,
  permanentlyDeleteWorkspaceFile,
  toggleStarFile,
  bulkWorkspaceAction,
  getWorkspaceFileActivity,
} from "../controllers/file.controller.js";
import {
  createFileFolder,
  getFolderTree,
  getFolderDetails,
  renameFolder,
  moveFolder,
  deleteFolder,
  restoreFolder,
  permanentlyDeleteFolder,
  toggleStarFolder,
  getFolderPermissions,
  updateFolderPermissions,
  getFolderActivity,
} from "../controllers/fileFolder.controller.js";
import {
  previewWorkspaceFile,
  streamWorkspaceFile,
  downloadWorkspaceFile,
  getFileVersions,
  uploadNewFileVersion,
  restoreFileVersion,
  getFilePermissions,
  updateFilePermissions,
  getFileActivity,
} from "../controllers/filePreviewAndVersion.controller.js";
import { protect } from "../middlewares/auth.middleware.js";
import { uploadWorkspaceFilesMiddleware } from "../middlewares/upload.middleware.js";
import { uploadRateLimiter } from "../middlewares/rateLimit.middleware.js";

const router = express.Router();

// Chunk upload multer uses temp disk storage (max 10MB per chunk)
const chunkUploadMulter = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

// Stream & download endpoints support either Bearer JWT OR short-lived HMAC preview token
router.get("/:id/stream", streamWorkspaceFile);
router.get("/:id/download", downloadWorkspaceFile);

// All remaining routes strictly require JWT authentication
router.use(protect);

// Listing, search, storage, activity & bulk
router.get("/", getWorkspaceFiles);
router.get("/search", searchWorkspaceFiles);
router.get("/storage", getStorageSummary);
router.get("/activity", getWorkspaceFileActivity);
router.post("/bulk", bulkWorkspaceAction);

// Upload flows (Direct-to-ImageKit, Chunked/Resumable, and Disk-Streamed Multi-File)
router.post("/upload/init", uploadRateLimiter, initWorkspaceUpload);
router.post("/upload/complete", uploadRateLimiter, completeDirectUpload);
router.post(
  "/upload/chunk/:sessionToken",
  uploadRateLimiter,
  chunkUploadMulter.single("chunk"),
  uploadFileChunk
);
router.post("/upload/chunk/:sessionToken/complete", uploadRateLimiter, completeChunkedUpload);
router.post("/upload", uploadRateLimiter, uploadWorkspaceFilesMiddleware(true), uploadWorkspaceFiles);

// Folder operations (defined BEFORE /:id routes)
router.get("/folders/tree", getFolderTree);
router.post("/folders", createFileFolder);
router.get("/folders/:folderId", getFolderDetails);
router.patch("/folders/:folderId/rename", renameFolder);
router.patch("/folders/:folderId/move", moveFolder);
router.delete("/folders/:folderId", deleteFolder);
router.post("/folders/:folderId/restore", restoreFolder);
router.delete("/folders/:folderId/permanent", permanentlyDeleteFolder);
router.post("/folders/:folderId/star", toggleStarFolder);
router.get("/folders/:folderId/permissions", getFolderPermissions);
router.patch("/folders/:folderId/permissions", updateFolderPermissions);
router.get("/folders/:folderId/activity", getFolderActivity);

// Single File CRUD, Preview, Versions, Permissions & Activity
router.get("/:id", getFileDetails);
router.get("/:id/preview", previewWorkspaceFile);
router.patch("/:id/rename", renameWorkspaceFile);
router.patch("/:id/move", moveWorkspaceFile);
router.delete("/:id", deleteWorkspaceFile);
router.post("/:id/restore", restoreWorkspaceFile);
router.delete("/:id/permanent", permanentlyDeleteWorkspaceFile);
router.post("/:id/star", toggleStarFile);
router.get("/:id/versions", getFileVersions);
router.post(
  "/:id/versions",
  uploadRateLimiter,
  uploadWorkspaceFilesMiddleware(true),
  uploadNewFileVersion
);
router.post("/:id/versions/:versionId/restore", restoreFileVersion);
router.get("/:id/permissions", getFilePermissions);
router.patch("/:id/permissions", updateFilePermissions);
router.get("/:id/activity", getFileActivity);

export default router;
