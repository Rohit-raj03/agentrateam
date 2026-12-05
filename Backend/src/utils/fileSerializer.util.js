import mongoose from "mongoose";
import WorkspaceFileModel from "../models/workspaceFile.model.js";
import FileFolderModel from "../models/fileFolder.model.js";
import { formatBytes } from "../services/fileStorage.service.js";
import { toIdString } from "../services/filePermission.service.js";
import { getFileExtension, sanitizeDisplayFileName } from "../services/fileValidation.service.js";

export const serializeFolder = (folder, currentUserId, effectivePerms = null, stats = null) => {
  const uid = toIdString(currentUserId);
  const starredBy = Array.isArray(folder.starredBy) ? folder.starredBy : [];
  const isStarred = starredBy.some((id) => toIdString(id) === uid);
  const createdByObj =
    folder.createdBy && typeof folder.createdBy === "object" && folder.createdBy.name
      ? {
          id: folder.createdBy._id?.toString() || folder.createdBy.id,
          name: folder.createdBy.name,
          email: folder.createdBy.email,
          avatar: folder.createdBy.avatar,
        }
      : null;

  const projectObj =
    folder.project && typeof folder.project === "object" && folder.project.name
      ? {
          id: folder.project._id?.toString() || folder.project.id,
          name: folder.project.name,
          key: folder.project.key,
          color: folder.project.color || folder.project.themeColor || "#4361EE",
        }
      : null;

  return {
    id: (folder._id || folder.id).toString(),
    _id: (folder._id || folder.id).toString(),
    resourceType: "folder",
    name: folder.name,
    description: folder.description || "",
    color: folder.color || "",
    category: folder.category || "custom",
    scope: folder.project ? "project" : "personal",
    projectId: projectObj ? projectObj.id : toIdString(folder.project) || null,
    project: projectObj,
    parentFolderId: toIdString(folder.parentFolder) || null,
    ancestors: (folder.ancestors || []).map((a) => toIdString(a)).filter(Boolean),
    depth: Number(folder.depth || 0),
    visibility: folder.visibility || (folder.project ? "project_members" : "private"),
    inheritParentPermissions: folder.inheritParentPermissions !== false,
    isStarred,
    isDeleted: Boolean(folder.isDeleted),
    deletedAt: folder.deletedAt || null,
    deletedBy: folder.deletedBy || null,
    purgeAfter: folder.purgeAfter || null,
    createdBy: createdByObj || toIdString(folder.createdBy),
    author: createdByObj?.name || "Team Member",
    filesCount: stats?.filesCount ?? folder.filesCount ?? 0,
    subfoldersCount: stats?.subfoldersCount ?? folder.subfoldersCount ?? 0,
    sizeBytes: stats?.sizeBytes ?? folder.sizeBytes ?? 0,
    size: formatBytes(stats?.sizeBytes ?? folder.sizeBytes ?? 0),
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
    permissions: effectivePerms || undefined,
  };
};

export const serializeWorkspaceFile = (file, currentUserId, effectivePerms = null) => {
  const uid = toIdString(currentUserId);
  const starredBy = Array.isArray(file.starredBy) ? file.starredBy : [];
  const isStarred = starredBy.some((id) => toIdString(id) === uid);

  const uploaderObj =
    file.uploadedBy && typeof file.uploadedBy === "object" && file.uploadedBy.name
      ? {
          id: file.uploadedBy._id?.toString() || file.uploadedBy.id,
          name: file.uploadedBy.name,
          email: file.uploadedBy.email,
          avatar: file.uploadedBy.avatar,
          jobTitle: file.uploadedBy.jobTitle || "",
        }
      : null;

  const projectObj =
    file.project && typeof file.project === "object" && file.project.name
      ? {
          id: file.project._id?.toString() || file.project.id,
          name: file.project.name,
          key: file.project.key,
          color: file.project.color || file.project.themeColor || "#4361EE",
        }
      : null;

  const folderObj =
    file.folderId && typeof file.folderId === "object" && file.folderId.name
      ? {
          id: file.folderId._id?.toString() || file.folderId.id,
          name: file.folderId.name,
        }
      : null;

  const sizeBytes = Number(file.sizeBytes || 0);
  const modifiedDate = file.lastModifiedAt || file.updatedAt || file.createdAt || new Date();

  return {
    id: (file._id || file.id).toString(),
    _id: (file._id || file.id).toString(),
    resourceType: "file",
    source: "workspace",
    name: file.name,
    originalName: file.originalName || file.name,
    extension: file.extension || getFileExtension(file.name),
    mimeType: file.mimeType || "application/octet-stream",
    fileType: file.fileType || "document",
    type: file.mimeType || file.fileType || "document",
    sizeBytes,
    size: formatBytes(sizeBytes),
    storageProvider: file.storageProvider || "imagekit",
    storageFileId: file.storageFileId || file.fileId || "",
    fileId: file.fileId || file.storageFileId || "",
    storagePath: file.storagePath || "",
    thumbnailUrl: file.thumbnailUrl || "",
    // Note: raw storage URL is never trusted alone; preview/download uses authorized endpoints
    projectId: projectObj ? projectObj.id : toIdString(file.project) || null,
    project: projectObj,
    folderId: folderObj ? folderObj.id : toIdString(file.folderId) || null,
    folder: folderObj ? folderObj.name : file.folder || "General",
    folderObj,
    uploadedBy: uploaderObj || toIdString(file.uploadedBy),
    author: uploaderObj?.name || "Team Member",
    authorAvatar: uploaderObj?.avatar || "",
    description: file.description || "",
    tags: Array.isArray(file.tags) ? file.tags : [],
    currentVersion: Number(file.currentVersion || 1),
    versionCount: Number(file.versionCount || 1),
    visibility: file.visibility || (file.project ? "project_members" : "private"),
    inheritParentPermissions: file.inheritParentPermissions !== false,
    sharedWithCount: Array.isArray(file.sharedWith) ? file.sharedWith.length : 0,
    isStarred,
    isDeleted: Boolean(file.isDeleted),
    deletedAt: file.deletedAt || null,
    deletedBy: file.deletedBy || null,
    purgeAfter: file.purgeAfter || null,
    lastAccessedAt: file.lastAccessedAt || file.updatedAt || file.createdAt,
    lastModifiedAt: modifiedDate,
    date: modifiedDate,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    permissions: effectivePerms || undefined,
  };
};

/**
 * Resolves a unique sibling file name when duplicatePolicy === 'keep_both'.
 */
export const resolveUniqueFileName = async ({
  baseName,
  projectId = null,
  folderId = null,
  userId,
}) => {
  const safeName = sanitizeDisplayFileName(baseName);
  const dotIdx = safeName.lastIndexOf(".");
  const stem = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const ext = dotIdx > 0 ? safeName.slice(dotIdx) : "";

  const scopeBase = projectId
    ? { project: projectId, folderId: folderId || null, isDeleted: { $ne: true } }
    : { project: null, uploadedBy: userId, folderId: folderId || null, isDeleted: { $ne: true } };

  const existing = await WorkspaceFileModel.find(scopeBase)
    .select("normalizedName")
    .lean();

  const usedSet = new Set(existing.map((e) => (e.normalizedName || "").toLowerCase()));
  if (!usedSet.has(safeName.toLowerCase())) {
    return safeName;
  }

  let counter = 1;
  while (counter < 1000) {
    const candidate = `${stem} (${counter})${ext}`;
    if (!usedSet.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter++;
  }
  return `${stem}_${Date.now()}${ext}`;
};

/**
 * Checks if a sibling folder with the same normalized name already exists.
 */
export const findDuplicateSiblingFolder = async ({
  name,
  projectId = null,
  parentFolderId = null,
  userId,
  excludeFolderId = null,
}) => {
  const normalizedName = String(name || "").trim().toLowerCase();
  const query = {
    normalizedName,
    parentFolder: parentFolderId || null,
    isDeleted: { $ne: true },
    ...(projectId ? { project: projectId } : { project: null, createdBy: userId }),
    ...(excludeFolderId && mongoose.Types.ObjectId.isValid(excludeFolderId)
      ? { _id: { $ne: excludeFolderId } }
      : {}),
  };
  return FileFolderModel.findOne(query).lean();
};
