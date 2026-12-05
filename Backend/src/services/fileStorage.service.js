import mongoose from "mongoose";
import WorkspaceFileModel from "../models/workspaceFile.model.js";
import FileFolderModel from "../models/fileFolder.model.js";
import FileVersionModel from "../models/fileVersion.model.js";
import FileActivityModel from "../models/fileActivity.model.js";
import TaskModel from "../models/task.model.js";
import config from "../config/config.js";
import { MEDIA_FOLDERS, safeCleanupFile } from "./imagekit.service.js";
import { getOrganizationSettingsData } from "./adminMonitoring.service.js";

export const formatBytes = (bytes = 0) => {
  const num = Number(bytes) || 0;
  if (num <= 0) return "0 B";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

export const resolveStorageFolderPath = (projectId = null, userId = null) => {
  if (projectId) {
    return `${MEDIA_FOLDERS.PROJECT_DOCS}/${projectId.toString()}`;
  }
  if (userId) {
    return `${MEDIA_FOLDERS.DOCUMENTS}/${userId.toString()}`;
  }
  return MEDIA_FOLDERS.DOCUMENTS;
};

/**
 * Safely deletes ImageKit assets only when ZERO active WorkspaceFiles, FileVersions,
 * or Task attachments reference that ImageKit fileId.
 */
export const cleanupUnreferencedWorkspaceFileIds = async (fileIds = []) => {
  const uniqueIds = [
    ...new Set(
      (fileIds || [])
        .map((id) => (id ? String(id).trim() : ""))
        .filter(Boolean)
    ),
  ];
  if (uniqueIds.length === 0) return;

  await Promise.allSettled(
    uniqueIds.map(async (ikFileId) => {
      try {
        const [wfRefs, verRefs, taskRefs] = await Promise.all([
          WorkspaceFileModel.countDocuments({
            $or: [{ fileId: ikFileId }, { storageFileId: ikFileId }],
          }),
          FileVersionModel.countDocuments({ storageFileId: ikFileId }),
          TaskModel.countDocuments({ "attachments.fileId": ikFileId }),
        ]);

        if (wfRefs === 0 && verRefs === 0 && taskRefs === 0) {
          await safeCleanupFile(ikFileId);
        }
      } catch (err) {
        console.warn(`Cleanup check failed for storageFileId ${ikFileId}:`, err?.message);
      }
    })
  );
};

/**
 * Computes storage usage & quota metrics across accessible workspace files and versions.
 */
export const computeStorageUsage = async ({
  user,
  accessibleProjectIds = [],
}) => {
  const userId = user._id || user.id;
  const isAdmin = user?.role === "admin";

  const scopeQuery = isAdmin
    ? {}
    : {
        $or: [
          { uploadedBy: userId },
          ...(accessibleProjectIds.length > 0
            ? [{ project: { $in: accessibleProjectIds } }]
            : []),
        ],
      };

  const [usageAgg, trashAgg, orgSettings] = await Promise.all([
    WorkspaceFileModel.aggregate([
      { $match: { ...scopeQuery, isDeleted: { $ne: true } } },
      {
        $group: {
          _id: null,
          totalBytes: { $sum: { $ifNull: ["$sizeBytes", 0] } },
          totalCount: { $sum: 1 },
        },
      },
    ]),
    WorkspaceFileModel.aggregate([
      { $match: { ...scopeQuery, isDeleted: true } },
      {
        $group: {
          _id: null,
          totalBytes: { $sum: { $ifNull: ["$sizeBytes", 0] } },
          totalCount: { $sum: 1 },
        },
      },
    ]),
    getOrganizationSettingsData(),
  ]);

  const activeBytes = Number(usageAgg?.[0]?.totalBytes || 0);
  const activeCount = Number(usageAgg?.[0]?.totalCount || 0);
  const trashBytes = Number(trashAgg?.[0]?.totalBytes || 0);
  const trashCount = Number(trashAgg?.[0]?.totalCount || 0);
  const totalBytes = activeBytes + trashBytes;
  const quotaBytes =
    Number(orgSettings?.storageQuotaBytes) || 50 * 1024 * 1024 * 1024;

  return {
    usedBytes: totalBytes,
    activeBytes,
    trashBytes,
    usedFormatted: formatBytes(totalBytes),
    quotaBytes,
    quotaFormatted: formatBytes(quotaBytes),
    totalFilesCount: activeCount,
    trashFilesCount: trashCount,
    percentageUsed: Math.min(
      100,
      quotaBytes > 0 ? Math.round((totalBytes / quotaBytes) * 100) : 0
    ),
    maxUploadFileSizeBytes: config.MAX_WORKSPACE_FILE_SIZE_BYTES,
    maxUploadFileSizeFormatted: formatBytes(config.MAX_WORKSPACE_FILE_SIZE_BYTES),
    trashRetentionDays: config.TRASH_RETENTION_DAYS,
  };
};

/**
 * Purges expired trashed files and folders past their purgeAfter retention timestamp.
 */
export const purgeExpiredTrash = async (limit = 50) => {
  const now = new Date();
  const expiredFiles = await WorkspaceFileModel.find({
    isDeleted: true,
    purgeAfter: { $ne: null, $lte: now },
  })
    .limit(limit)
    .lean();

  if (expiredFiles.length > 0) {
    const fileIds = expiredFiles.map((f) => f._id);
    const versions = await FileVersionModel.find({
      file: { $in: fileIds },
    }).lean();

    const ikIds = [
      ...expiredFiles.map((f) => f.storageFileId || f.fileId),
      ...versions.map((v) => v.storageFileId),
    ].filter(Boolean);

    await Promise.all([
      WorkspaceFileModel.deleteMany({ _id: { $in: fileIds } }),
      FileVersionModel.deleteMany({ file: { $in: fileIds } }),
      FileActivityModel.deleteMany({ file: { $in: fileIds } }),
    ]);

    await cleanupUnreferencedWorkspaceFileIds(ikIds);
  }

  const expiredFolders = await FileFolderModel.find({
    isDeleted: true,
    purgeAfter: { $ne: null, $lte: now },
  })
    .select("_id")
    .limit(limit)
    .lean();

  if (expiredFolders.length > 0) {
    const folderIds = expiredFolders.map((f) => f._id);
    await FileFolderModel.deleteMany({ _id: { $in: folderIds } });
  }
};

/**
 * Cascade cleanup when a Project is permanently deleted.
 */
export const deleteProjectDocumentsCascade = async (projectId) => {
  if (!projectId || !mongoose.Types.ObjectId.isValid(projectId)) return;
  const isWorkspaceFileMocked = WorkspaceFileModel.find !== mongoose.Model.find;
  if (!mongoose.connection?.db && !isWorkspaceFileMocked) return;

  const projectFiles = await WorkspaceFileModel.find({ project: projectId })
    .select("_id fileId storageFileId")
    .lean();

  const fileIds = projectFiles.map((f) => f._id);
  const versions =
    fileIds.length > 0
      ? await FileVersionModel.find({ file: { $in: fileIds } })
          .select("storageFileId")
          .lean()
      : [];

  const ikFileIds = [
    ...projectFiles.map((f) => f.storageFileId || f.fileId),
    ...versions.map((v) => v.storageFileId),
  ].filter(Boolean);

  await Promise.all([
    WorkspaceFileModel.deleteMany({ project: projectId }),
    FileFolderModel.deleteMany({ project: projectId }),
    ...(fileIds.length > 0
      ? [FileVersionModel.deleteMany({ file: { $in: fileIds } })]
      : []),
    FileActivityModel.deleteMany({ project: projectId }),
  ]);

  await cleanupUnreferencedWorkspaceFileIds(ikFileIds);
};

export default {
  formatBytes,
  resolveStorageFolderPath,
  cleanupUnreferencedWorkspaceFileIds,
  computeStorageUsage,
  purgeExpiredTrash,
  deleteProjectDocumentsCascade,
};
