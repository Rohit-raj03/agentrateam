import mongoose from "mongoose";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import WorkspaceFileModel from "../models/workspaceFile.model.js";
import FileFolderModel from "../models/fileFolder.model.js";
import FileVersionModel from "../models/fileVersion.model.js";
import FileActivityModel from "../models/fileActivity.model.js";
import FileUploadSessionModel from "../models/fileUploadSession.model.js";
import ProjectModel from "../models/project.model.js";
import TaskModel from "../models/task.model.js";
import config from "../config/config.js";
import {
  uploadFileStream,
  getClientUploadAuth,
  getImageKitFileDetails,
  safeCleanupFile,
} from "../services/imagekit.service.js";
import {
  WORKSPACE_ALLOWED_EXTENSIONS,
  BLOCKED_DANGEROUS_EXTENSIONS,
  sanitizeDisplayFileName,
  getFileExtension,
  getWorkspaceFileCategory,
  readFileHeaderSlice,
  scanFileSafety,
  computeFileSha256Stream,
  sanitizeSvgContent,
} from "../services/fileValidation.service.js";
import {
  resolveEffectivePermissions,
  resolveFolderAncestors,
  getAccessibleProjectsForUser,
  toIdString,
  ALL_TRUE_PERMISSIONS,
} from "../services/filePermission.service.js";
import {
  computeStorageUsage,
  resolveStorageFolderPath,
  cleanupUnreferencedWorkspaceFileIds,
  purgeExpiredTrash,
  formatBytes,
} from "../services/fileStorage.service.js";
import { recordFileActivity } from "../services/fileActivity.service.js";
import {
  serializeFolder,
  serializeWorkspaceFile,
  resolveUniqueFileName,
} from "../utils/fileSerializer.util.js";
import { cleanupTempFiles } from "../middlewares/upload.middleware.js";
import { escapeRegex } from "../utils/regex.util.js";
import { parsePagination } from "../utils/controller.util.js";
import { validateImageKitUrl } from "../services/task.service.js";
import { buildAccessibleTaskQuery } from "../services/policy.service.js";

const TYPE_FILTER_EXTENSIONS = {
  document: ["pdf", "doc", "docx", "txt", "rtf"],
  documents: ["pdf", "doc", "docx", "txt", "rtf"],
  pdf: ["pdf"],
  image: ["png", "jpg", "jpeg", "webp", "gif", "svg"],
  images: ["png", "jpg", "jpeg", "webp", "gif", "svg"],
  video: ["mp4", "webm", "mov"],
  videos: ["mp4", "webm", "mov"],
  spreadsheet: ["xls", "xlsx", "csv"],
  spreadsheets: ["xls", "xlsx", "csv"],
  presentation: ["ppt", "pptx"],
  presentations: ["ppt", "pptx"],
  archive: ["zip"],
  archives: ["zip"],
  text: ["txt"],
};

const getTrashPurgeDate = () =>
  new Date(Date.now() + (Number(config.TRASH_RETENTION_DAYS) || 30) * 86400000);

const buildBreadcrumbs = async ({ project, folderDoc }) => {
  const crumbs = [];
  if (project) {
    crumbs.push({
      id: project._id.toString(),
      name: project.name,
      type: "project",
      projectId: project._id.toString(),
      folderId: null,
    });
  }
  if (folderDoc) {
    const ancestors = await resolveFolderAncestors(folderDoc);
    for (const anc of ancestors) {
      crumbs.push({
        id: anc._id.toString(),
        name: anc.name,
        type: "folder",
        projectId: project ? project._id.toString() : null,
        folderId: anc._id.toString(),
      });
    }
    crumbs.push({
      id: folderDoc._id.toString(),
      name: folderDoc.name,
      type: "folder",
      projectId: project ? project._id.toString() : null,
      folderId: folderDoc._id.toString(),
    });
  }
  return crumbs;
};

const resolveFolderStatsMap = async (folderIds = [], projectId = null) => {
  if (!folderIds.length) return new Map();
  const objIds = folderIds.map((id) => new mongoose.Types.ObjectId(id));

  const [fileAgg, subAgg] = await Promise.all([
    WorkspaceFileModel.aggregate([
      { $match: { folderId: { $in: objIds }, isDeleted: { $ne: true } } },
      {
        $group: {
          _id: "$folderId",
          filesCount: { $sum: 1 },
          sizeBytes: { $sum: { $ifNull: ["$sizeBytes", 0] } },
        },
      },
    ]),
    FileFolderModel.aggregate([
      { $match: { parentFolder: { $in: objIds }, isDeleted: { $ne: true } } },
      { $group: { _id: "$parentFolder", subfoldersCount: { $sum: 1 } } },
    ]),
  ]);

  const map = new Map();
  for (const row of fileAgg) {
    map.set(row._id.toString(), {
      filesCount: row.filesCount || 0,
      sizeBytes: row.sizeBytes || 0,
      subfoldersCount: 0,
    });
  }
  for (const row of subAgg) {
    const existing = map.get(row._id.toString()) || {
      filesCount: 0,
      sizeBytes: 0,
      subfoldersCount: 0,
    };
    existing.subfoldersCount = row.subfoldersCount || 0;
    map.set(row._id.toString(), existing);
  }
  return map;
};

/**
 * Helper to validate target project & folder context for reads/uploads
 */
const resolveWorkspaceTargetContext = async ({
  user,
  projectId,
  folderId,
  requiredPermission = "canView",
}) => {
  let project = null;
  if (projectId && projectId !== "personal" && projectId !== "none") {
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return { errorStatus: 400, errorMessage: "Invalid project ID format" };
    }
    project = await ProjectModel.findById(projectId).lean();
    if (!project) {
      return { errorStatus: 404, errorMessage: "Project not found" };
    }
  }

  let folderDoc = null;
  let ancestors = [];
  if (folderId) {
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return { errorStatus: 400, errorMessage: "Invalid folder ID format" };
    }
    folderDoc = await FileFolderModel.findById(folderId).lean();
    if (!folderDoc || folderDoc.isDeleted) {
      return { errorStatus: 404, errorMessage: "Target folder not found or is in Trash" };
    }
    if (project && toIdString(folderDoc.project) !== project._id.toString()) {
      return { errorStatus: 400, errorMessage: "Folder does not belong to the specified project" };
    }
    if (!project && folderDoc.project) {
      project = await ProjectModel.findById(folderDoc.project).lean();
      if (!project) {
        return { errorStatus: 404, errorMessage: "Associated project not found" };
      }
    }
    ancestors = await resolveFolderAncestors(folderDoc);
  }

  const permCheck = await resolveEffectivePermissions({
    user,
    project,
    resource: folderDoc,
    ancestors,
  });

  if (!permCheck.allowed || (requiredPermission && !permCheck.permissions?.[requiredPermission])) {
    return {
      errorStatus: 403,
      errorMessage: `You do not have permission (${requiredPermission}) in this workspace`,
    };
  }

  return {
    project,
    folderDoc,
    ancestors,
    permissions: permCheck.permissions,
    projectRole: permCheck.projectRole,
  };
};

/**
 * Filter items by resolved effective permissions (defense-in-depth against IDOR/visibility bypass).
 */
const filterAuthorizedItems = async ({
  items = [],
  user,
  projectMap,
  allowDeleted = false,
}) => {
  const folderCache = new Map();
  const result = [];

  const getAncestorsCached = async (item) => {
    const parentKey = toIdString(item.folderId || item.parentFolder);
    if (!parentKey) return [];
    if (folderCache.has(parentKey)) return folderCache.get(parentKey);

    const parentDoc = await FileFolderModel.findById(parentKey).lean();
    if (!parentDoc) {
      folderCache.set(parentKey, []);
      return [];
    }
    const anc = [...(await resolveFolderAncestors(parentDoc)), parentDoc];
    folderCache.set(parentKey, anc);
    return anc;
  };

  for (const item of items) {
    if (!allowDeleted && item.isDeleted) continue;
    const pid = toIdString(item.project);
    let project = pid ? projectMap.get(pid) : null;
    if (pid && !project && user?.role !== "admin") {
      continue;
    }
    if (pid && !project && user?.role === "admin") {
      project = await ProjectModel.findById(pid).lean();
      if (project) projectMap.set(pid, project);
    }

    const ancestors = await getAncestorsCached(item);
    const permRes = await resolveEffectivePermissions({
      user,
      project,
      resource: item,
      ancestors,
    });

    if (permRes.allowed) {
      result.push({ item, permissions: permRes.permissions });
    }
  }
  return result;
};

/**
 * @desc    List workspace files, folders, projects, storage usage, and breadcrumbs
 * @route   GET /api/files
 * @access  Private
 */
export const getWorkspaceFiles = async (req, res) => {
  try {
    // Non-blocking periodic expiration purge
    purgeExpiredTrash(25).catch(() => {});

    const userId = req.user._id;
    const {
      view = "my-files",
      projectId = null,
      folderId = null,
      type = "all",
      extension = "",
      uploader = "",
      search = "",
      dateFrom = "",
      dateTo = "",
      sortBy = "lastModifiedAt",
      sortDir = "desc",
      includeTaskAttachments = "false",
      page,
      limit,
    } = req.query || {};

    const { pageNum, limitNum, skip } = parsePagination({ page, limit }, 100);
    const { projects, projectIds, projectMap } = await getAccessibleProjectsForUser(req.user);

    const normalizedView = String(view || "my-files").toLowerCase();
    let activeProject = null;
    let activeFolder = null;
    let breadcrumbs = [];
    let currentPermissions = { ...ALL_TRUE_PERMISSIONS };

    // Validate projectId / folderId when navigating inside a workspace
    if (projectId || folderId) {
      const ctx = await resolveWorkspaceTargetContext({
        user: req.user,
        projectId,
        folderId,
        requiredPermission: "canView",
      });
      if (ctx.errorStatus) {
        return res.status(ctx.errorStatus).json({
          success: false,
          message: ctx.errorMessage,
        });
      }
      activeProject = ctx.project;
      activeFolder = ctx.folderDoc;
      currentPermissions = ctx.permissions;
      breadcrumbs = await buildBreadcrumbs({
        project: activeProject,
        folderDoc: activeFolder,
      });
    }

    // Build folder & file MongoDB filters per view
    let folderQuery = { isDeleted: { $ne: true } };
    let fileQuery = { isDeleted: { $ne: true } };

    if (normalizedView === "trash") {
      folderQuery = {
        isDeleted: true,
        trashedWithParent: { $ne: true },
        $or: [
          { createdBy: userId },
          ...(projectIds.length > 0 ? [{ project: { $in: projectIds } }] : []),
        ],
      };
      fileQuery = {
        isDeleted: true,
        trashedWithParent: { $ne: true },
        $or: [
          { uploadedBy: userId },
          ...(projectIds.length > 0 ? [{ project: { $in: projectIds } }] : []),
        ],
      };
    } else if (normalizedView === "starred") {
      folderQuery.starredBy = userId;
      fileQuery.starredBy = userId;
      if (req.user.role !== "admin") {
        const accessClause = {
          $or: [
            { createdBy: userId },
            { "sharedWith.user": userId },
            ...(projectIds.length > 0 ? [{ project: { $in: projectIds } }] : []),
          ],
        };
        folderQuery.$and = [accessClause];
        fileQuery.$and = [
          {
            $or: [
              { uploadedBy: userId },
              { "sharedWith.user": userId },
              ...(projectIds.length > 0 ? [{ project: { $in: projectIds } }] : []),
            ],
          },
        ];
      }
    } else if (normalizedView === "shared") {
      // Shared with Me: files/folders shared explicitly with user OR project items uploaded by teammates
      folderQuery = {
        isDeleted: { $ne: true },
        $or: [
          { "sharedWith.user": userId },
          ...(projectIds.length > 0
            ? [{ project: { $in: projectIds }, createdBy: { $ne: userId } }]
            : []),
        ],
      };
      fileQuery = {
        isDeleted: { $ne: true },
        $or: [
          { "sharedWith.user": userId },
          ...(projectIds.length > 0
            ? [{ project: { $in: projectIds }, uploadedBy: { $ne: userId } }]
            : []),
        ],
      };
    } else if (normalizedView === "recent") {
      // Recent Files: files modified or accessed within accessible projects/personal space
      folderQuery = { _id: null }; // Recent view focuses on files
      if (req.user.role !== "admin") {
        fileQuery.$or = [
          { uploadedBy: userId },
          { "sharedWith.user": userId },
          ...(projectIds.length > 0 ? [{ project: { $in: projectIds } }] : []),
        ];
      }
    } else if (normalizedView === "projects" || activeProject) {
      if (activeProject) {
        folderQuery.project = activeProject._id;
        folderQuery.parentFolder = activeFolder ? activeFolder._id : null;
        fileQuery.project = activeProject._id;
        fileQuery.folderId = activeFolder ? activeFolder._id : null;
      } else {
        // Project root directory view (returns projects as top-level workspaces + optional search items)
        folderQuery = { _id: null };
        fileQuery = { _id: null };
      }
    } else {
      // Default: "my-files" (personal workspace root or activeFolder)
      if (activeFolder) {
        folderQuery.project = activeFolder.project || null;
        folderQuery.parentFolder = activeFolder._id;
        fileQuery.project = activeFolder.project || null;
        fileQuery.folderId = activeFolder._id;
      } else {
        folderQuery.project = null;
        folderQuery.createdBy = userId;
        folderQuery.parentFolder = null;
        fileQuery.project = null;
        fileQuery.uploadedBy = userId;
        fileQuery.folderId = null;
      }
    }

    // Apply search, type, extension, uploader, date filters (on files, and name search on folders)
    const fileAndConditions = fileQuery.$and ? [...fileQuery.$and] : [];
    const folderAndConditions = folderQuery.$and ? [...folderQuery.$and] : [];

    if (search && search.trim()) {
      const s = escapeRegex(search.trim());
      const rx = { $regex: s, $options: "i" };
      // Also match project names
      const matchingProjIds = projects
        .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
        .map((p) => p._id);

      fileAndConditions.push({
        $or: [
          { name: rx },
          { originalName: rx },
          { extension: rx },
          { description: rx },
          { tags: rx },
          ...(matchingProjIds.length > 0 ? [{ project: { $in: matchingProjIds } }] : []),
        ],
      });
      folderAndConditions.push({ name: rx });

      // When searching inside My Files / Projects root or inside a folder, search across authorized subtree
      if (!searchOnlyCurrentFolder(req.query)) {
        if (activeFolder) {
          const descendantFolders = await FileFolderModel.find({
            ancestors: activeFolder._id,
            isDeleted: { $ne: true },
          })
            .select("_id")
            .lean();
          const subtreeFolderIds = [activeFolder._id, ...descendantFolders.map((d) => d._id)];
          folderQuery.parentFolder = { $in: subtreeFolderIds };
          fileQuery.folderId = { $in: subtreeFolderIds };
        } else {
          delete folderQuery.parentFolder;
          delete fileQuery.folderId;
          if (normalizedView === "projects" && !activeProject) {
            folderQuery = {
              isDeleted: { $ne: true },
              project: { $in: projectIds },
              name: rx,
            };
            fileQuery = {
              isDeleted: { $ne: true },
              project: { $in: projectIds },
            };
          }
        }
      }
    }

    if (type && type !== "all" && type !== "ALL") {
      const exts = TYPE_FILTER_EXTENSIONS[String(type).toLowerCase()];
      if (exts) {
        fileAndConditions.push({
          $or: [{ extension: { $in: exts } }, { fileType: String(type).toLowerCase() }],
        });
      } else {
        fileAndConditions.push({ fileType: String(type).toLowerCase() });
      }
    }

    if (extension && extension.trim()) {
      const cleanExt = extension.trim().replace(/^\./, "").toLowerCase();
      fileAndConditions.push({ extension: cleanExt });
    }

    if (uploader && mongoose.Types.ObjectId.isValid(uploader)) {
      fileAndConditions.push({ uploadedBy: uploader });
    }

    if (dateFrom || dateTo) {
      const dateCond = {};
      if (dateFrom && !Number.isNaN(Date.parse(dateFrom))) {
        dateCond.$gte = new Date(dateFrom);
      }
      if (dateTo && !Number.isNaN(Date.parse(dateTo))) {
        dateCond.$lte = new Date(dateTo);
      }
      if (Object.keys(dateCond).length > 0) {
        fileAndConditions.push({ lastModifiedAt: dateCond });
      }
    }

    if (fileAndConditions.length > 0) fileQuery.$and = fileAndConditions;
    if (folderAndConditions.length > 0) folderQuery.$and = folderAndConditions;

    const dirNum = String(sortDir).toLowerCase() === "asc" ? 1 : -1;
    const sortMap = {
      name: { normalizedName: dirNum, createdAt: -1 },
      dateModified: { lastModifiedAt: dirNum, updatedAt: dirNum },
      lastModifiedAt: { lastModifiedAt: dirNum, updatedAt: dirNum },
      createdAt: { createdAt: dirNum },
      size: { sizeBytes: dirNum },
      sizeBytes: { sizeBytes: dirNum },
      type: { fileType: dirNum, extension: dirNum },
    };
    const fileSort =
      normalizedView === "recent"
        ? { lastAccessedAt: -1, lastModifiedAt: -1 }
        : sortMap[sortBy] || { lastModifiedAt: -1 };
    const folderSort = sortBy === "name" ? { normalizedName: dirNum } : { updatedAt: -1 };

    const [rawFolders, rawFiles, storage] = await Promise.all([
      FileFolderModel.find(folderQuery)
        .populate("createdBy", "name email avatar")
        .populate("project", "name key color themeColor")
        .sort(folderSort)
        .limit(200)
        .lean(),
      WorkspaceFileModel.find(fileQuery)
        .populate("uploadedBy", "name email avatar jobTitle")
        .populate("project", "name key color themeColor")
        .populate("folderId", "name")
        .sort(fileSort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      computeStorageUsage({ user: req.user, accessibleProjectIds: projectIds }),
    ]);

    const allowDeleted = normalizedView === "trash";
    const [authorizedFolders, authorizedFiles, totalEstimate] = await Promise.all([
      filterAuthorizedItems({ items: rawFolders, user: req.user, projectMap, allowDeleted }),
      filterAuthorizedItems({ items: rawFiles, user: req.user, projectMap, allowDeleted }),
      WorkspaceFileModel.countDocuments(fileQuery),
    ]);

    const statsMap = await resolveFolderStatsMap(
      authorizedFolders.map((f) => f.item._id),
      activeProject?._id
    );

    const serializedFolders = authorizedFolders.map(({ item, permissions }) =>
      serializeFolder(item, userId, permissions, statsMap.get(item._id.toString()))
    );

    let serializedFiles = authorizedFiles.map(({ item, permissions }) =>
      serializeWorkspaceFile(item, userId, permissions)
    );

    // Optional backwards-compatible task attachments merge if requested explicitly
    if (includeTaskAttachments === "true" && normalizedView !== "trash") {
      const taskQuery =
        req.user.role === "admin"
          ? { "attachments.0": { $exists: true } }
          : {
              $and: [
                buildAccessibleTaskQuery(projectIds, req.user),
                { "attachments.0": { $exists: true } },
              ],
            };
      const accessibleTasks = await TaskModel.find(taskQuery)
        .populate("creator", "name email avatar")
        .populate("project", "name key color")
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();

      const taskFiles = accessibleTasks.flatMap((task) =>
        (task.attachments || []).map((att, idx) => ({
          id: (att._id || att.id || `${task._id}-att-${idx}`).toString(),
          resourceType: "file",
          source: "task",
          name: att.fileName || att.name || "Task Attachment",
          extension: getFileExtension(att.fileName || att.name || ""),
          mimeType: att.mimeType || "application/octet-stream",
          fileType: att.fileType || "document",
          sizeBytes: Number(att.fileSize || 0),
          size: formatBytes(att.fileSize || 0),
          date: att.uploadedAt || task.createdAt || new Date(),
          lastModifiedAt: att.uploadedAt || task.createdAt || new Date(),
          author: task.creator?.name || "Team Member",
          taskName: task.title || "Task Attachment",
          taskId: task._id?.toString(),
          projectId: task.project?._id?.toString() || null,
          project: task.project
            ? { id: task.project._id.toString(), name: task.project.name, color: task.project.color }
            : null,
          url: att.fileUrl || att.url || "",
          permissions: { canView: true, canDownload: true },
        }))
      );
      serializedFiles = [...serializedFiles, ...taskFiles];
    }

    // Build per-project document summary counts for Project Documents view
    let projectWorkspaces = [];
    if (normalizedView === "projects" || !projectId) {
      const projCounts = await WorkspaceFileModel.aggregate([
        {
          $match: {
            project: { $in: projectIds },
            isDeleted: { $ne: true },
          },
        },
        {
          $group: {
            _id: "$project",
            filesCount: { $sum: 1 },
            sizeBytes: { $sum: { $ifNull: ["$sizeBytes", 0] } },
            lastModifiedAt: { $max: "$lastModifiedAt" },
          },
        },
      ]);
      const pFolderCounts = await FileFolderModel.aggregate([
        {
          $match: {
            project: { $in: projectIds },
            isDeleted: { $ne: true },
          },
        },
        {
          $group: {
            _id: "$project",
            foldersCount: { $sum: 1 },
          },
        },
      ]);

      const fStatMap = new Map(projCounts.map((r) => [r._id.toString(), r]));
      const dStatMap = new Map(pFolderCounts.map((r) => [r._id.toString(), r]));

      projectWorkspaces = await Promise.all(
        projects.map(async (p) => {
          const pidStr = p._id.toString();
          const fsStat = fStatMap.get(pidStr) || { filesCount: 0, sizeBytes: 0 };
          const dsStat = dStatMap.get(pidStr) || { foldersCount: 0 };
          const permRes = await resolveEffectivePermissions({
            user: req.user,
            project: p,
            resource: null,
          });
          return {
            id: pidStr,
            _id: pidStr,
            name: p.name,
            key: p.key,
            category: p.category,
            status: p.status,
            color: p.color || p.themeColor || "#4361EE",
            membersCount: (p.members || []).length,
            filesCount: fsStat.filesCount || 0,
            foldersCount: dsStat.foldersCount || 0,
            sizeBytes: fsStat.sizeBytes || 0,
            size: formatBytes(fsStat.sizeBytes || 0),
            lastModifiedAt: fsStat.lastModifiedAt || p.updatedAt,
            projectRole: permRes.projectRole,
            permissions: permRes.permissions,
          };
        })
      );
    }

    return res.status(200).json({
      success: true,
      view: normalizedView,
      files: serializedFiles,
      folders: serializedFolders,
      projects: projectWorkspaces,
      breadcrumbs,
      activeProject: activeProject
        ? {
            id: activeProject._id.toString(),
            name: activeProject.name,
            key: activeProject.key,
            color: activeProject.color || activeProject.themeColor || "#4361EE",
          }
        : null,
      activeFolder: activeFolder ? serializeFolder(activeFolder, userId) : null,
      currentPermissions,
      storage,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalEstimate,
        totalPages: Math.max(1, Math.ceil(totalEstimate / limitNum)),
      },
    });
  } catch (error) {
    console.error("getWorkspaceFiles error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching workspace files",
    });
  }
};

function searchOnlyCurrentFolder(query = {}) {
  return String(query.scopeFolderOnly || "").toLowerCase() === "true";
}

/**
 * @desc    Search accessible files and folders across projects and personal files
 * @route   GET /api/files/search
 * @access  Private
 */
export const searchWorkspaceFiles = async (req, res) => {
  try {
    req.query = {
      ...req.query,
      view: req.query.projectId ? "projects" : "recent",
    };
    return getWorkspaceFiles(req, res);
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error searching files",
    });
  }
};

/**
 * @desc    Get real-time storage summary
 * @route   GET /api/files/storage
 * @access  Private
 */
export const getStorageSummary = async (req, res) => {
  try {
    const { projectIds } = await getAccessibleProjectsForUser(req.user);
    const storage = await computeStorageUsage({
      user: req.user,
      accessibleProjectIds: projectIds,
    });
    return res.status(200).json({
      success: true,
      storage,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error calculating storage usage",
    });
  }
};

/**
 * @desc    Initialize direct-to-ImageKit or chunked upload session with server validation
 * @route   POST /api/files/upload/init
 * @access  Private
 */
export const initWorkspaceUpload = async (req, res) => {
  try {
    const {
      fileName,
      sizeBytes = 0,
      mimeType = "application/octet-stream",
      projectId = null,
      folderId = null,
      targetFileId = null,
      duplicatePolicy = "keep_both",
      changeNote = "",
      mode = "direct",
      totalChunks = 1,
    } = req.body || {};

    if (!fileName || typeof fileName !== "string") {
      return res.status(400).json({
        success: false,
        message: "fileName is required",
      });
    }

    const safeName = sanitizeDisplayFileName(fileName);
    const ext = getFileExtension(safeName);
    if (!ext || BLOCKED_DANGEROUS_EXTENSIONS.has(ext) || !WORKSPACE_ALLOWED_EXTENSIONS.includes(ext)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported or blocked file extension '.${ext || "unknown"}'.`,
      });
    }

    const sizeNum = Number(sizeBytes);
    if (!Number.isFinite(sizeNum) || sizeNum <= 0) {
      return res.status(400).json({
        success: false,
        message: "File size must be greater than 0 bytes",
      });
    }

    if (sizeNum > config.MAX_WORKSPACE_FILE_SIZE_BYTES) {
      const maxMb = (config.MAX_WORKSPACE_FILE_SIZE_BYTES / (1024 * 1024)).toFixed(0);
      return res.status(400).json({
        success: false,
        message: `File '${safeName}' exceeds the maximum allowed size of ${maxMb}MB.`,
      });
    }

    let resolvedProjectId = projectId;
    let resolvedFolderId = folderId;

    if (targetFileId) {
      if (!mongoose.Types.ObjectId.isValid(targetFileId)) {
        return res.status(400).json({ success: false, message: "Invalid targetFileId format" });
      }
      const existingFile = await WorkspaceFileModel.findById(targetFileId).lean();
      if (!existingFile || existingFile.isDeleted) {
        return res.status(404).json({ success: false, message: "Target file not found" });
      }
      const permCheck = await resolveEffectivePermissions({
        user: req.user,
        resource: existingFile,
      });
      if (!permCheck.allowed || !permCheck.permissions?.canEdit) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to upload a new version of this file",
        });
      }
      resolvedProjectId = existingFile.project ? existingFile.project.toString() : null;
      resolvedFolderId = existingFile.folderId ? existingFile.folderId.toString() : null;
    } else {
      const ctx = await resolveWorkspaceTargetContext({
        user: req.user,
        projectId: resolvedProjectId,
        folderId: resolvedFolderId,
        requiredPermission: "canUpload",
      });
      if (ctx.errorStatus) {
        return res.status(ctx.errorStatus).json({
          success: false,
          message: ctx.errorMessage,
        });
      }
    }

    const { projectIds } = await getAccessibleProjectsForUser(req.user);
    const storage = await computeStorageUsage({
      user: req.user,
      accessibleProjectIds: projectIds,
    });
    if (storage.usedBytes + sizeNum > storage.quotaBytes) {
      return res.status(400).json({
        success: false,
        message: "Workspace storage quota exceeded. Please free up space in Trash before uploading.",
      });
    }

    const storageFolderPath = resolveStorageFolderPath(resolvedProjectId, req.user._id);
    const uniqueFileName = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}_${safeName.replace(
      /[^a-zA-Z0-9._-]/g,
      "_"
    )}`;
    const sessionToken = crypto.randomBytes(24).toString("hex");

    const isSvg = ext === "svg";
    const directAuth = mode === "direct" && !isSvg ? getClientUploadAuth(1800) : null;
    const effectiveMode = directAuth && mode === "direct" ? "direct" : "chunked";

    let tempDir = "";
    if (effectiveMode === "chunked") {
      tempDir = path.join(os.tmpdir(), `zyra_chunk_${sessionToken}`);
      await fs.promises.mkdir(tempDir, { recursive: true });
    }

    await FileUploadSessionModel.create({
      sessionToken,
      user: req.user._id,
      project: resolvedProjectId || null,
      folderId: resolvedFolderId || null,
      targetFileId: targetFileId || null,
      mode: effectiveMode,
      originalName: safeName,
      uniqueFileName,
      extension: ext,
      declaredMimeType: mimeType,
      sizeBytes: sizeNum,
      totalChunks: Math.max(1, Number(totalChunks) || 1),
      tempDir,
      storageFolderPath,
      duplicatePolicy: ["keep_both", "replace", "skip"].includes(duplicatePolicy)
        ? duplicatePolicy
        : "keep_both",
      changeNote: String(changeNote || "").slice(0, 500),
      status: "initialized",
    });

    return res.status(200).json({
      success: true,
      sessionToken,
      mode: effectiveMode,
      storageFolderPath,
      uniqueFileName,
      ...(directAuth ? { imagekitAuth: directAuth } : {}),
    });
  } catch (error) {
    console.error("initWorkspaceUpload error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to initialize upload session",
    });
  }
};

/**
 * Helper to create/update WorkspaceFile & FileVersion after storage upload succeeds
 */
const persistUploadedFileRecord = async ({
  user,
  project = null,
  folderDoc = null,
  targetFile = null,
  originalName,
  mimeType,
  fileCategory,
  ext,
  sizeBytes,
  storageResult,
  checksumSha256 = "",
  duplicatePolicy = "keep_both",
  changeNote = "",
}) => {
  const safeName = sanitizeDisplayFileName(originalName);

  // Handle replacement / versioning of an existing file
  let existingSibling = targetFile;
  if (!existingSibling && duplicatePolicy === "replace") {
    const scopeQuery = project
      ? {
          project: project._id,
          folderId: folderDoc ? folderDoc._id : null,
          normalizedName: safeName.toLowerCase(),
          isDeleted: { $ne: true },
        }
      : {
          project: null,
          uploadedBy: user._id,
          folderId: folderDoc ? folderDoc._id : null,
          normalizedName: safeName.toLowerCase(),
          isDeleted: { $ne: true },
        };
    existingSibling = await WorkspaceFileModel.findOne(scopeQuery);
  }

  if (!existingSibling && duplicatePolicy === "skip") {
    const scopeQuery = project
      ? {
          project: project._id,
          folderId: folderDoc ? folderDoc._id : null,
          normalizedName: safeName.toLowerCase(),
          isDeleted: { $ne: true },
        }
      : {
          project: null,
          uploadedBy: user._id,
          folderId: folderDoc ? folderDoc._id : null,
          normalizedName: safeName.toLowerCase(),
          isDeleted: { $ne: true },
        };
    const dup = await WorkspaceFileModel.findOne(scopeQuery).lean();
    if (dup) {
      return { skipped: true, existing: dup };
    }
  }

  if (existingSibling) {
    const permCheck = await resolveEffectivePermissions({
      user,
      project,
      resource: existingSibling,
    });
    if (!permCheck.allowed || !permCheck.permissions?.canEdit) {
      const err = new Error("You are not authorized to overwrite or create a new version of this file");
      err.statusCode = 403;
      throw err;
    }

    const nextVersionNumber = Number(existingSibling.versionCount || existingSibling.currentVersion || 1) + 1;

    await FileVersionModel.updateMany(
      { file: existingSibling._id, isCurrent: true },
      { $set: { isCurrent: false } }
    );

    await FileVersionModel.create({
      file: existingSibling._id,
      project: existingSibling.project || null,
      versionNumber: nextVersionNumber,
      name: safeName,
      originalName: safeName,
      mimeType,
      extension: ext,
      sizeBytes,
      storageProvider: "imagekit",
      storageFileId: storageResult.fileId,
      storagePath: storageResult.filePath || "",
      url: storageResult.url,
      thumbnailUrl: storageResult.thumbnailUrl || (fileCategory === "image" ? storageResult.url : ""),
      checksumSha256,
      uploadedBy: user._id,
      changeNote: changeNote || `Uploaded version ${nextVersionNumber}`,
      isCurrent: true,
    });

    existingSibling.name = safeName;
    existingSibling.originalName = safeName;
    existingSibling.extension = ext;
    existingSibling.mimeType = mimeType;
    existingSibling.fileType = fileCategory;
    existingSibling.sizeBytes = sizeBytes;
    existingSibling.storageFileId = storageResult.fileId;
    existingSibling.fileId = storageResult.fileId;
    existingSibling.storagePath = storageResult.filePath || "";
    existingSibling.url = storageResult.url;
    existingSibling.thumbnailUrl =
      storageResult.thumbnailUrl || (fileCategory === "image" ? storageResult.url : "");
    existingSibling.checksumSha256 = checksumSha256;
    existingSibling.currentVersion = nextVersionNumber;
    existingSibling.versionCount = nextVersionNumber;
    existingSibling.updatedBy = user._id;
    existingSibling.lastModifiedAt = new Date();
    await existingSibling.save();

    await recordFileActivity({
      project,
      resourceType: "file",
      file: existingSibling,
      folder: folderDoc,
      resourceName: existingSibling.name,
      actor: user,
      action: "FILE_VERSION_UPLOADED",
      details: `Uploaded v${nextVersionNumber}${changeNote ? `: ${changeNote}` : ""}`,
      metadata: { versionNumber: nextVersionNumber, sizeBytes },
    });

    return { file: existingSibling, isNewVersion: true };
  }

  // Create new file (with keep_both deduplication)
  const finalName = await resolveUniqueFileName({
    baseName: safeName,
    projectId: project ? project._id : null,
    folderId: folderDoc ? folderDoc._id : null,
    userId: user._id,
  });

  const fileDoc = await WorkspaceFileModel.create({
    name: finalName,
    originalName: safeName,
    extension: ext,
    mimeType,
    fileType: fileCategory,
    sizeBytes,
    storageProvider: "imagekit",
    storageFileId: storageResult.fileId,
    fileId: storageResult.fileId,
    storagePath: storageResult.filePath || "",
    url: storageResult.url,
    thumbnailUrl: storageResult.thumbnailUrl || (fileCategory === "image" ? storageResult.url : ""),
    checksumSha256,
    project: project ? project._id : null,
    folderId: folderDoc ? folderDoc._id : null,
    folder: folderDoc ? folderDoc.name : project ? project.name : "My Files",
    uploadedBy: user._id,
    updatedBy: user._id,
    visibility: project ? "project_members" : "private",
    lastAccessedAt: new Date(),
    lastModifiedAt: new Date(),
  });

  await FileVersionModel.create({
    file: fileDoc._id,
    project: fileDoc.project || null,
    versionNumber: 1,
    name: fileDoc.name,
    originalName: fileDoc.originalName,
    mimeType: fileDoc.mimeType,
    extension: fileDoc.extension,
    sizeBytes: fileDoc.sizeBytes,
    storageProvider: "imagekit",
    storageFileId: fileDoc.storageFileId,
    storagePath: fileDoc.storagePath,
    url: fileDoc.url,
    thumbnailUrl: fileDoc.thumbnailUrl,
    checksumSha256,
    uploadedBy: user._id,
    changeNote: changeNote || "Initial version",
    isCurrent: true,
  });

  await recordFileActivity({
    project,
    resourceType: "file",
    file: fileDoc,
    folder: folderDoc,
    resourceName: fileDoc.name,
    actor: user,
    action: "FILE_UPLOADED",
    details: `Uploaded ${fileDoc.name} (${formatBytes(sizeBytes)})`,
    metadata: { sizeBytes, mimeType },
  });

  return { file: fileDoc, isNewVersion: false };
};

/**
 * @desc    Complete direct browser-to-ImageKit upload session
 * @route   POST /api/files/upload/complete
 * @access  Private
 */
export const completeDirectUpload = async (req, res) => {
  const { sessionToken, fileId, url, size, filePath, thumbnailUrl } = req.body || {};

  try {
    if (!sessionToken || !fileId || !url) {
      return res.status(400).json({
        success: false,
        message: "sessionToken, fileId, and url are required",
      });
    }

    if (!validateImageKitUrl(url)) {
      return res.status(400).json({
        success: false,
        message: "Invalid storage URL. Only authorized ImageKit HTTPS URLs are permitted.",
      });
    }

    const session = await FileUploadSessionModel.findOne({
      sessionToken,
      user: req.user._id,
      status: { $in: ["initialized", "uploading"] },
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Upload session not found or expired",
      });
    }

    const verifiedAsset = await getImageKitFileDetails(fileId);
    const verifiedSize = Number(verifiedAsset?.size || size || session.sizeBytes);

    if (verifiedSize > config.MAX_WORKSPACE_FILE_SIZE_BYTES) {
      await safeCleanupFile(fileId);
      return res.status(400).json({
        success: false,
        message: "Uploaded file exceeded allowed size limit and was rolled back.",
      });
    }

    let project = null;
    if (session.project) {
      project = await ProjectModel.findById(session.project).lean();
    }
    let folderDoc = null;
    if (session.folderId) {
      folderDoc = await FileFolderModel.findById(session.folderId).lean();
    }
    let targetFile = null;
    if (session.targetFileId) {
      targetFile = await WorkspaceFileModel.findById(session.targetFileId);
    }

    const result = await persistUploadedFileRecord({
      user: req.user,
      project,
      folderDoc,
      targetFile,
      originalName: session.originalName,
      mimeType: session.declaredMimeType,
      fileCategory: getWorkspaceFileCategory(session.declaredMimeType, session.originalName),
      ext: session.extension,
      sizeBytes: verifiedSize,
      storageResult: {
        fileId: String(fileId).trim(),
        url: String(url).trim(),
        filePath: verifiedAsset?.filePath || filePath || "",
        thumbnailUrl: verifiedAsset?.thumbnailUrl || thumbnailUrl || "",
      },
      duplicatePolicy: session.duplicatePolicy,
      changeNote: session.changeNote,
    });

    if (result.skipped) {
      await safeCleanupFile(fileId);
      session.status = "completed";
      await session.save();
      return res.status(200).json({
        success: true,
        skipped: true,
        message: `Skipped duplicate file "${session.originalName}".`,
      });
    }

    session.status = "completed";
    await session.save();

    const populated = await WorkspaceFileModel.findById(result.file._id)
      .populate("uploadedBy", "name email avatar jobTitle")
      .populate("project", "name key color themeColor")
      .populate("folderId", "name")
      .lean();

    const serialized = serializeWorkspaceFile(populated || result.file, req.user._id, ALL_TRUE_PERMISSIONS);

    return res.status(201).json({
      success: true,
      message: `${serialized.name} uploaded successfully`,
      file: serialized,
      files: [serialized],
      data: serialized,
    });
  } catch (error) {
    if (fileId) {
      await safeCleanupFile(fileId);
    }
    console.error("completeDirectUpload error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to finalize upload",
    });
  }
};

/**
 * @desc    Receive an individual chunk for large/resumable uploads
 * @route   POST /api/files/upload/chunk/:sessionToken
 * @access  Private
 */
export const uploadFileChunk = async (req, res) => {
  try {
    const { sessionToken } = req.params;
    const chunkIndex = Number(req.body?.chunkIndex ?? req.headers["x-chunk-index"]);

    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      return res.status(400).json({
        success: false,
        message: "Valid chunkIndex is required",
      });
    }

    const session = await FileUploadSessionModel.findOne({
      sessionToken,
      user: req.user._id,
      mode: "chunked",
      status: { $in: ["initialized", "uploading"] },
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Chunk upload session not found or expired",
      });
    }

    const chunkFile = req.file || (Array.isArray(req.files) ? req.files[0] : null);
    if (!chunkFile || (!chunkFile.path && !chunkFile.buffer)) {
      return res.status(400).json({
        success: false,
        message: "Chunk binary payload is required",
      });
    }

    await fs.promises.mkdir(session.tempDir, { recursive: true });
    const chunkDest = path.join(session.tempDir, `chunk_${String(chunkIndex).padStart(6, "0")}`);
    if (chunkFile.path) {
      await fs.promises.rename(chunkFile.path, chunkDest);
    } else {
      await fs.promises.writeFile(chunkDest, chunkFile.buffer);
    }

    if (!session.receivedChunks.includes(chunkIndex)) {
      session.receivedChunks.push(chunkIndex);
    }
    session.status = "uploading";
    await session.save();

    return res.status(200).json({
      success: true,
      chunkIndex,
      receivedCount: session.receivedChunks.length,
      totalChunks: session.totalChunks,
    });
  } catch (error) {
    console.error("uploadFileChunk error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to store upload chunk",
    });
  }
};

/**
 * @desc    Assemble chunks on disk, verify magic bytes, stream to ImageKit, and save record
 * @route   POST /api/files/upload/chunk/:sessionToken/complete
 * @access  Private
 */
export const completeChunkedUpload = async (req, res) => {
  const { sessionToken } = req.params;
  let assembledPath = "";
  let uploadedFileId = "";

  try {
    const session = await FileUploadSessionModel.findOne({
      sessionToken,
      user: req.user._id,
      mode: "chunked",
      status: { $in: ["initialized", "uploading"] },
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Chunk upload session not found or expired",
      });
    }

    if (session.receivedChunks.length < session.totalChunks) {
      return res.status(400).json({
        success: false,
        message: `Upload incomplete: received ${session.receivedChunks.length} of ${session.totalChunks} chunks.`,
      });
    }

    assembledPath = path.join(session.tempDir, `assembled_${session.uniqueFileName}`);
    const writeStream = fs.createWriteStream(assembledPath);

    for (let i = 0; i < session.totalChunks; i++) {
      const chunkPath = path.join(session.tempDir, `chunk_${String(i).padStart(6, "0")}`);
      const chunkData = await fs.promises.readFile(chunkPath);
      await new Promise((resolve, reject) => {
        writeStream.write(chunkData, (err) => (err ? reject(err) : resolve()));
      });
    }

    await new Promise((resolve) => writeStream.end(resolve));

    const header = await readFileHeaderSlice(assembledPath, 8192);
    const scanResult = scanFileSafety({
      buffer: header,
      originalName: session.originalName,
      declaredMime: session.declaredMimeType,
    });

    if (!scanResult.clean) {
      return res.status(400).json({
        success: false,
        message: scanResult.reason,
      });
    }

    if (scanResult.ext === "svg") {
      const rawSvg = await fs.promises.readFile(assembledPath, "utf8");
      const sanitizedSvg = sanitizeSvgContent(rawSvg);
      await fs.promises.writeFile(assembledPath, sanitizedSvg, "utf8");
    }

    const stat = await fs.promises.stat(assembledPath);
    const checksumSha256 = await computeFileSha256Stream(assembledPath);

    const storageResult = await uploadFileStream({
      filePath: assembledPath,
      originalName: session.originalName,
      folder: session.storageFolderPath,
      tags: ["workspace", session.project ? session.project.toString() : "personal", req.user._id.toString()],
    });
    uploadedFileId = storageResult.fileId;

    let project = session.project ? await ProjectModel.findById(session.project).lean() : null;
    let folderDoc = session.folderId ? await FileFolderModel.findById(session.folderId).lean() : null;
    let targetFile = session.targetFileId ? await WorkspaceFileModel.findById(session.targetFileId) : null;

    const result = await persistUploadedFileRecord({
      user: req.user,
      project,
      folderDoc,
      targetFile,
      originalName: session.originalName,
      mimeType: scanResult.verifiedMime,
      fileCategory: scanResult.fileCategory,
      ext: scanResult.ext,
      sizeBytes: stat.size,
      storageResult,
      checksumSha256,
      duplicatePolicy: session.duplicatePolicy,
      changeNote: session.changeNote,
    });

    if (result.skipped) {
      await safeCleanupFile(uploadedFileId);
      session.status = "completed";
      await session.save();
      return res.status(200).json({
        success: true,
        skipped: true,
        message: `Skipped duplicate file "${session.originalName}".`,
      });
    }

    session.status = "completed";
    await session.save();

    const populated = await WorkspaceFileModel.findById(result.file._id)
      .populate("uploadedBy", "name email avatar jobTitle")
      .populate("project", "name key color themeColor")
      .populate("folderId", "name")
      .lean();

    const serialized = serializeWorkspaceFile(populated || result.file, req.user._id, ALL_TRUE_PERMISSIONS);

    return res.status(201).json({
      success: true,
      message: `${serialized.name} uploaded successfully`,
      file: serialized,
      files: [serialized],
      data: serialized,
    });
  } catch (error) {
    if (uploadedFileId) {
      await safeCleanupFile(uploadedFileId);
    }
    console.error("completeChunkedUpload error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to assemble uploaded chunks",
    });
  } finally {
    const sessionDoc = await FileUploadSessionModel.findOne({ sessionToken }).select("tempDir").lean().catch(() => null);
    if (sessionDoc?.tempDir) {
      await fs.promises.rm(sessionDoc.tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
};

/**
 * @desc    Upload single or multiple files via backend disk stream to ImageKit
 * @route   POST /api/files/upload
 * @access  Private
 */
export const uploadWorkspaceFiles = async (req, res) => {
  const files = req.uploadedWorkspaceFiles || [];
  const createdIkFileIds = [];

  try {
    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one file to upload.",
      });
    }

    const projectId = req.body?.projectId || null;
    const folderId = req.body?.folderId || null;
    const duplicatePolicy = ["keep_both", "replace", "skip"].includes(req.body?.duplicatePolicy)
      ? req.body.duplicatePolicy
      : "keep_both";
    const changeNote = String(req.body?.changeNote || "").slice(0, 500);

    const ctx = await resolveWorkspaceTargetContext({
      user: req.user,
      projectId,
      folderId,
      requiredPermission: "canUpload",
    });

    if (ctx.errorStatus) {
      return res.status(ctx.errorStatus).json({
        success: false,
        message: ctx.errorMessage,
      });
    }

    const { projectIds } = await getAccessibleProjectsForUser(req.user);
    const storage = await computeStorageUsage({
      user: req.user,
      accessibleProjectIds: projectIds,
    });
    const batchBytes = files.reduce((sum, f) => sum + Number(f.size || 0), 0);
    if (storage.usedBytes + batchBytes > storage.quotaBytes) {
      return res.status(400).json({
        success: false,
        message: "Workspace storage quota exceeded.",
      });
    }

    const ikFolder = resolveStorageFolderPath(ctx.project?._id, req.user._id);
    const savedFiles = [];
    const skippedFiles = [];

    for (const file of files) {
      const checksumSha256 = file.path
        ? await computeFileSha256Stream(file.path)
        : crypto.createHash("sha256").update(file.buffer || "").digest("hex");

      const storageResult = await uploadFileStream({
        filePath: file.path || null,
        buffer: file.path ? null : file.buffer,
        originalName: file.safeOriginalName || file.originalname,
        folder: ikFolder,
        tags: [
          "workspace",
          ctx.project ? ctx.project._id.toString() : "personal",
          req.user._id.toString(),
        ],
      });
      createdIkFileIds.push(storageResult.fileId);

      const persisted = await persistUploadedFileRecord({
        user: req.user,
        project: ctx.project,
        folderDoc: ctx.folderDoc,
        originalName: file.safeOriginalName || file.originalname,
        mimeType: file.verifiedMimeType || file.mimetype,
        fileCategory: file.fileCategory || getWorkspaceFileCategory(file.verifiedMimeType || file.mimetype, file.originalname),
        ext: file.fileExtension || getFileExtension(file.originalname),
        sizeBytes: Number(file.size || storageResult.size || 0),
        storageResult,
        checksumSha256,
        duplicatePolicy,
        changeNote,
      });

      if (persisted.skipped) {
        await safeCleanupFile(storageResult.fileId);
        skippedFiles.push(file.originalname);
      } else {
        const serialized = serializeWorkspaceFile(
          persisted.file,
          req.user._id,
          ctx.permissions
        );
        serialized.author = req.user.name || "You";
        if (ctx.project) {
          serialized.project = {
            id: ctx.project._id.toString(),
            name: ctx.project.name,
            key: ctx.project.key,
            color: ctx.project.color || ctx.project.themeColor || "#4361EE",
          };
        }
        savedFiles.push(serialized);
      }
    }

    return res.status(201).json({
      success: true,
      message:
        skippedFiles.length > 0 && savedFiles.length === 0
          ? `Skipped ${skippedFiles.length} duplicate file(s).`
          : `${savedFiles.length} file(s) uploaded successfully`,
      files: savedFiles,
      skippedFiles,
      data: savedFiles,
    });
  } catch (error) {
    for (const ikId of createdIkFileIds) {
      await safeCleanupFile(ikId);
    }
    console.error("uploadWorkspaceFiles error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to upload workspace files",
    });
  } finally {
    await cleanupTempFiles(files);
  }
};

/**
 * @desc    Get single file metadata + effective permissions + breadcrumbs
 * @route   GET /api/files/:id
 * @access  Private
 */
export const getFileDetails = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id)
      .populate("uploadedBy", "name email avatar jobTitle")
      .populate("updatedBy", "name email avatar")
      .populate("project", "name key color themeColor owner manager members")
      .populate("folderId", "name parentFolder ancestors")
      .lean();

    if (!fileDoc) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });

    if (!permRes.allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this file",
      });
    }

    const breadcrumbs = await buildBreadcrumbs({
      project: fileDoc.project,
      folderDoc: fileDoc.folderId,
    });

    const serialized = serializeWorkspaceFile(fileDoc, req.user._id, permRes.permissions);

    return res.status(200).json({
      success: true,
      file: serialized,
      data: serialized,
      breadcrumbs,
      permissions: permRes.permissions,
    });
  } catch (error) {
    console.error("getFileDetails error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching file details",
    });
  }
};

/**
 * @desc    Rename a file
 * @route   PATCH /api/files/:id/rename
 * @access  Private
 */
export const renameWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    const rawName = String(req.body?.name || "").trim();

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }
    if (!rawName) {
      return res.status(400).json({ success: false, message: "New file name is required" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed || !permRes.permissions?.canRename) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to rename this file",
      });
    }

    const safeName = sanitizeDisplayFileName(rawName);
    // Preserve original extension if user omitted extension in rename input
    const finalName =
      fileDoc.extension && !safeName.includes(".")
        ? `${safeName}.${fileDoc.extension}`
        : safeName;

    const dup = await WorkspaceFileModel.findOne({
      _id: { $ne: fileDoc._id },
      project: fileDoc.project ? fileDoc.project._id : null,
      folderId: fileDoc.folderId || null,
      ...(fileDoc.project ? {} : { uploadedBy: fileDoc.uploadedBy }),
      normalizedName: finalName.toLowerCase(),
      isDeleted: { $ne: true },
    }).lean();

    if (dup) {
      return res.status(409).json({
        success: false,
        message: `A file named "${finalName}" already exists in this folder`,
      });
    }

    const oldName = fileDoc.name;
    fileDoc.name = finalName;
    fileDoc.updatedBy = req.user._id;
    fileDoc.lastModifiedAt = new Date();
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: fileDoc.folderId,
      resourceName: finalName,
      actor: req.user,
      action: "FILE_RENAMED",
      details: `Renamed "${oldName}" to "${finalName}"`,
      metadata: { oldName, newName: finalName },
    });

    const serialized = serializeWorkspaceFile(fileDoc, req.user._id, permRes.permissions);

    return res.status(200).json({
      success: true,
      message: "File renamed successfully",
      file: serialized,
      data: serialized,
    });
  } catch (error) {
    console.error("renameWorkspaceFile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error renaming file",
    });
  }
};

/**
 * @desc    Move a file to another folder within the same workspace/project
 * @route   PATCH /api/files/:id/move
 * @access  Private
 */
export const moveWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    const { targetFolderId = null } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const sourcePerm = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!sourcePerm.allowed || !sourcePerm.permissions?.canMove) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to move this file",
      });
    }

    let targetFolder = null;
    if (targetFolderId) {
      if (!mongoose.Types.ObjectId.isValid(targetFolderId)) {
        return res.status(400).json({ success: false, message: "Invalid targetFolderId format" });
      }
      targetFolder = await FileFolderModel.findById(targetFolderId).lean();
      if (!targetFolder || targetFolder.isDeleted) {
        return res.status(404).json({ success: false, message: "Destination folder not found" });
      }
      if (toIdString(targetFolder.project) !== toIdString(fileDoc.project)) {
        return res.status(400).json({
          success: false,
          message: "Cannot move files across different projects or workspaces",
        });
      }
      const targetPerm = await resolveEffectivePermissions({
        user: req.user,
        project: fileDoc.project,
        resource: targetFolder,
      });
      if (!targetPerm.allowed || !targetPerm.permissions?.canUpload) {
        return res.status(403).json({
          success: false,
          message: "You do not have upload/write permission in the destination folder",
        });
      }
    }

    const finalName = await resolveUniqueFileName({
      baseName: fileDoc.name,
      projectId: fileDoc.project ? fileDoc.project._id : null,
      folderId: targetFolder ? targetFolder._id : null,
      userId: fileDoc.uploadedBy,
    });

    fileDoc.folderId = targetFolder ? targetFolder._id : null;
    fileDoc.folder = targetFolder
      ? targetFolder.name
      : fileDoc.project
      ? fileDoc.project.name
      : "My Files";
    fileDoc.name = finalName;
    fileDoc.updatedBy = req.user._id;
    fileDoc.lastModifiedAt = new Date();
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: targetFolder,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "FILE_MOVED",
      details: `Moved "${fileDoc.name}" to ${targetFolder ? targetFolder.name : "Root"}`,
      metadata: { targetFolderId: targetFolder ? targetFolder._id.toString() : null },
    });

    const serialized = serializeWorkspaceFile(fileDoc, req.user._id, sourcePerm.permissions);

    return res.status(200).json({
      success: true,
      message: "File moved successfully",
      file: serialized,
      data: serialized,
    });
  } catch (error) {
    console.error("moveWorkspaceFile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error moving file",
    });
  }
};

/**
 * @desc    Soft-delete (move to Trash) a workspace file
 * @route   DELETE /api/files/:id
 * @access  Private
 */
export const deleteWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || req.query?.reason || "").trim().slice(0, 500);

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });

    if (!permRes.allowed || !permRes.permissions?.canDelete) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this file",
      });
    }

    if (fileDoc.isDeleted) {
      return res.status(200).json({
        success: true,
        message: "File is already in Trash",
      });
    }

    fileDoc.isDeleted = true;
    fileDoc.deletedAt = new Date();
    fileDoc.deletedBy = req.user._id;
    fileDoc.deletedReason = reason;
    fileDoc.trashedWithParent = false;
    fileDoc.purgeAfter = getTrashPurgeDate();
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: fileDoc.folderId,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "FILE_TRASHED",
      details: reason ? `Moved to Trash (${reason})` : "Moved file to Trash",
    });

    return res.status(200).json({
      success: true,
      message: `"${fileDoc.name}" moved to Trash`,
    });
  } catch (error) {
    console.error("deleteWorkspaceFile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting file",
    });
  }
};

/**
 * @desc    Restore a soft-deleted file from Trash
 * @route   POST /api/files/:id/restore
 * @access  Private
 */
export const restoreWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || !fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "Trashed file not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    const isDeleter = toIdString(fileDoc.deletedBy) === req.user._id.toString();

    if (!permRes.allowed || (!permRes.permissions?.canRestore && !isDeleter)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to restore this file",
      });
    }

    // If parent folder is still deleted or gone, restore safely to workspace/project root
    let targetFolder = fileDoc.folderId
      ? await FileFolderModel.findById(fileDoc.folderId).lean()
      : null;
    if (!targetFolder || targetFolder.isDeleted) {
      fileDoc.folderId = null;
      fileDoc.folder = fileDoc.project ? fileDoc.project.name : "My Files";
      targetFolder = null;
    }

    fileDoc.name = await resolveUniqueFileName({
      baseName: fileDoc.name,
      projectId: fileDoc.project ? fileDoc.project._id : null,
      folderId: fileDoc.folderId,
      userId: fileDoc.uploadedBy,
    });
    fileDoc.isDeleted = false;
    fileDoc.deletedAt = null;
    fileDoc.deletedBy = null;
    fileDoc.deletedReason = "";
    fileDoc.trashedWithParent = false;
    fileDoc.purgeAfter = null;
    fileDoc.lastModifiedAt = new Date();
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: targetFolder,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "FILE_RESTORED",
      details: `Restored "${fileDoc.name}" from Trash`,
    });

    const serialized = serializeWorkspaceFile(fileDoc, req.user._id, permRes.permissions);

    return res.status(200).json({
      success: true,
      message: `"${fileDoc.name}" restored successfully`,
      file: serialized,
      data: serialized,
    });
  } catch (error) {
    console.error("restoreWorkspaceFile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error restoring file",
    });
  }
};

/**
 * @desc    Permanently delete a file and clean up unreferenced ImageKit version blobs
 * @route   DELETE /api/files/:id/permanent
 * @access  Private
 */
export const permanentlyDeleteWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    const canPermDelete =
      req.user.role === "admin" ||
      permRes.projectRole === "Owner" ||
      permRes.projectRole === "Admin" ||
      permRes.projectRole === "PersonalOwner" ||
      (permRes.permissions?.canDelete && toIdString(fileDoc.uploadedBy) === req.user._id.toString());

    if (!permRes.allowed || !canPermDelete) {
      return res.status(403).json({
        success: false,
        message: "Only project owners/admins or authorized file owners can permanently delete files",
      });
    }

    const versions = await FileVersionModel.find({ file: fileDoc._id }).lean();
    const ikFileIds = [
      fileDoc.storageFileId || fileDoc.fileId,
      ...versions.map((v) => v.storageFileId),
    ].filter(Boolean);

    await Promise.all([
      WorkspaceFileModel.findByIdAndDelete(fileDoc._id),
      FileVersionModel.deleteMany({ file: fileDoc._id }),
    ]);

    await cleanupUnreferencedWorkspaceFileIds(ikFileIds);

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc._id,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "FILE_PERMANENTLY_DELETED",
      details: `Permanently deleted "${fileDoc.name}" and ${versions.length} version(s)`,
    });

    return res.status(200).json({
      success: true,
      message: `"${fileDoc.name}" permanently deleted`,
    });
  } catch (error) {
    console.error("permanentlyDeleteWorkspaceFile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error permanently deleting file",
    });
  }
};

/**
 * @desc    Toggle star/unstar for a file
 * @route   POST /api/files/:id/star
 * @access  Private
 */
export const toggleStarFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this file",
      });
    }

    const uid = req.user._id.toString();
    const currentlyStarred = (fileDoc.starredBy || []).some((s) => s.toString() === uid);
    if (currentlyStarred) {
      fileDoc.starredBy = (fileDoc.starredBy || []).filter((s) => s.toString() !== uid);
    } else {
      fileDoc.starredBy = [...(fileDoc.starredBy || []), req.user._id];
    }
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      resourceName: fileDoc.name,
      actor: req.user,
      action: currentlyStarred ? "RESOURCE_UNSTARRED" : "RESOURCE_STARRED",
      details: `${currentlyStarred ? "Unstarred" : "Starred"} "${fileDoc.name}"`,
    });

    return res.status(200).json({
      success: true,
      isStarred: !currentlyStarred,
      message: currentlyStarred ? "Removed from Starred" : "Added to Starred",
    });
  } catch (error) {
    console.error("toggleStarFile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating starred status",
    });
  }
};

/**
 * @desc    Bulk actions across files and folders (trash, restore, permanent_delete, star, unstar)
 * @route   POST /api/files/bulk
 * @access  Private
 */
export const bulkWorkspaceAction = async (req, res) => {
  try {
    const { action, fileIds = [], folderIds = [] } = req.body || {};
    const validActions = new Set(["trash", "restore", "permanent_delete", "star", "unstar"]);
    if (!validActions.has(action)) {
      return res.status(400).json({ success: false, message: "Unsupported bulk action" });
    }

    let processed = 0;
    let denied = 0;

    for (const fid of Array.isArray(fileIds) ? fileIds.slice(0, 50) : []) {
      if (!mongoose.Types.ObjectId.isValid(fid)) continue;
      const f = await WorkspaceFileModel.findById(fid).populate("project", "name owner manager members");
      if (!f) continue;

      const permRes = await resolveEffectivePermissions({ user: req.user, project: f.project, resource: f });
      if (!permRes.allowed) {
        denied++;
        continue;
      }

      if (action === "trash" && permRes.permissions.canDelete && !f.isDeleted) {
        f.isDeleted = true;
        f.deletedAt = new Date();
        f.deletedBy = req.user._id;
        f.trashedWithParent = false;
        f.purgeAfter = getTrashPurgeDate();
        await f.save();
        processed++;
      } else if (
        action === "restore" &&
        f.isDeleted &&
        (permRes.permissions.canRestore || toIdString(f.deletedBy) === req.user._id.toString())
      ) {
        f.isDeleted = false;
        f.deletedAt = null;
        f.deletedBy = null;
        f.trashedWithParent = false;
        f.purgeAfter = null;
        await f.save();
        processed++;
      } else if (action === "star") {
        const uid = req.user._id.toString();
        if (!f.starredBy.some((s) => s.toString() === uid)) {
          f.starredBy.push(req.user._id);
          await f.save();
        }
        processed++;
      } else if (action === "unstar") {
        const uid = req.user._id.toString();
        f.starredBy = f.starredBy.filter((s) => s.toString() !== uid);
        await f.save();
        processed++;
      } else if (
        action === "permanent_delete" &&
        (req.user.role === "admin" ||
          ["Owner", "Admin", "PersonalOwner"].includes(permRes.projectRole) ||
          (permRes.permissions.canDelete && toIdString(f.uploadedBy) === req.user._id.toString()))
      ) {
        const versions = await FileVersionModel.find({ file: f._id }).lean();
        const ikIds = [f.storageFileId || f.fileId, ...versions.map((v) => v.storageFileId)].filter(Boolean);
        await WorkspaceFileModel.findByIdAndDelete(f._id);
        await FileVersionModel.deleteMany({ file: f._id });
        await cleanupUnreferencedWorkspaceFileIds(ikIds);
        processed++;
      } else {
        denied++;
      }
    }

    for (const dirId of Array.isArray(folderIds) ? folderIds.slice(0, 50) : []) {
      if (!mongoose.Types.ObjectId.isValid(dirId)) continue;
      const folder = await FileFolderModel.findById(dirId).populate("project", "name owner manager members");
      if (!folder) continue;
      const permRes = await resolveEffectivePermissions({ user: req.user, project: folder.project, resource: folder });
      if (!permRes.allowed) {
        denied++;
        continue;
      }

      if (action === "trash" && permRes.permissions.canDelete && !folder.isDeleted) {
        const now = new Date();
        const purgeAfter = getTrashPurgeDate();
        const descFolders = await FileFolderModel.find({ ancestors: folder._id, isDeleted: { $ne: true } })
          .select("_id")
          .lean();
        const descIds = descFolders.map((d) => d._id);

        await Promise.all([
          FileFolderModel.updateOne(
            { _id: folder._id },
            { $set: { isDeleted: true, deletedAt: now, deletedBy: req.user._id, trashedWithParent: false, purgeAfter } }
          ),
          ...(descIds.length > 0
            ? [
                FileFolderModel.updateMany(
                  { _id: { $in: descIds } },
                  { $set: { isDeleted: true, deletedAt: now, deletedBy: req.user._id, trashedWithParent: true, purgeAfter } }
                ),
              ]
            : []),
          WorkspaceFileModel.updateMany(
            { folderId: { $in: [folder._id, ...descIds] }, isDeleted: { $ne: true } },
            { $set: { isDeleted: true, deletedAt: now, deletedBy: req.user._id, trashedWithParent: true, purgeAfter } }
          ),
        ]);
        processed++;
      } else if (action === "star") {
        const uid = req.user._id.toString();
        if (!folder.starredBy.some((s) => s.toString() === uid)) {
          folder.starredBy.push(req.user._id);
          await folder.save();
        }
        processed++;
      } else if (action === "unstar") {
        const uid = req.user._id.toString();
        folder.starredBy = folder.starredBy.filter((s) => s.toString() !== uid);
        await folder.save();
        processed++;
      } else {
        denied++;
      }
    }

    return res.status(200).json({
      success: true,
      processed,
      denied,
      message: `Processed ${processed} item(s)${denied > 0 ? ` (${denied} skipped due to permissions)` : ""}`,
    });
  } catch (error) {
    console.error("bulkWorkspaceAction error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error performing bulk action",
    });
  }
};

/**
 * @desc    Get document activity logs across accessible projects/personal files
 * @route   GET /api/files/activity
 * @access  Private
 */
export const getWorkspaceFileActivity = async (req, res) => {
  try {
    const { projectId = null, page, limit } = req.query || {};
    const { pageNum, limitNum, skip } = parsePagination({ page, limit }, 100);
    const { projectIds } = await getAccessibleProjectsForUser(req.user);

    const filter = {};
    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ success: false, message: "Invalid project ID format" });
      }
      const project = await ProjectModel.findById(projectId).lean();
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }
      const perm = await resolveEffectivePermissions({ user: req.user, project });
      if (!perm.allowed) {
        return res.status(403).json({ success: false, message: "Access denied to project activity" });
      }
      filter.project = projectId;
    } else if (req.user.role !== "admin") {
      filter.$or = [
        { actor: req.user._id },
        ...(projectIds.length > 0 ? [{ project: { $in: projectIds } }] : []),
      ];
    }

    const [total, activities] = await Promise.all([
      FileActivityModel.countDocuments(filter),
      FileActivityModel.find(filter)
        .populate("actor", "name email avatar")
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      activities,
      data: activities,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error) {
    console.error("getWorkspaceFileActivity error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching document activity",
    });
  }
};

export default {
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
};
