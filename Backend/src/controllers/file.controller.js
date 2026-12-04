import mongoose from "mongoose";
import WorkspaceFileModel from "../models/workspaceFile.model.js";
import FileFolderModel from "../models/fileFolder.model.js";
import TaskModel from "../models/task.model.js";
import ProjectModel from "../models/project.model.js";
import { uploadImage, safeCleanupFile, MEDIA_FOLDERS } from "../services/imagekit.service.js";
import { buildPersonalProjectQuery, buildAccessibleTaskQuery } from "../services/policy.service.js";
import { getOrganizationSettingsData, recordSystemAuditLog } from "../services/adminMonitoring.service.js";

const SYSTEM_FOLDERS = [
  { id: "sys-design", name: "Design System & UI", category: "image", isDefault: true },
  { id: "sys-specs", name: "Product Specs & PRDs", category: "doc", isDefault: true },
  { id: "sys-videos", name: "Video Walkthroughs", category: "video", isDefault: true },
  { id: "sys-code", name: "Code & Prototypes", category: "code", isDefault: true },
];

const classifyFileCategory = (name = "", mimeType = "", fileType = "") => {
  const n = name.toLowerCase();
  const t = `${mimeType} ${fileType}`.toLowerCase();
  if (t.includes("image") || /\.(png|jpg|jpeg|svg|webp|gif|fig)$/.test(n)) return "Design System & UI";
  if (t.includes("video") || /\.(mp4|mov|webm|mkv)$/.test(n)) return "Video Walkthroughs";
  if (t.includes("code") || t.includes("json") || t.includes("zip") || /\.(js|jsx|ts|tsx|html|css|json|zip)$/.test(n)) {
    return "Code & Prototypes";
  }
  return "Product Specs & PRDs";
};

const formatBytes = (bytes = 0) => {
  const num = Number(bytes) || 0;
  if (num <= 0) return "0 B";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

/**
 * @desc    Get accessible workspace files, task attachments, folders, and real storage usage
 * @route   GET /api/files
 * @access  Private
 */
export const getWorkspaceFiles = async (req, res) => {
  try {
    const isAdmin = req.user?.role === "admin";
    const userId = req.user._id;

    let accessibleTasks = [];
    if (isAdmin) {
      accessibleTasks = await TaskModel.find({ "attachments.0": { $exists: true } })
        .populate("creator", "name email avatar")
        .sort({ createdAt: -1 })
        .lean();
    } else {
      const projects = await ProjectModel.find(buildPersonalProjectQuery(req.user))
        .select("_id")
        .lean();
      const projectIds = projects.map((p) => p._id);
      accessibleTasks = await TaskModel.find({
        $and: [
          buildAccessibleTaskQuery(projectIds, req.user),
          { "attachments.0": { $exists: true } },
        ],
      })
        .populate("creator", "name email avatar")
        .sort({ createdAt: -1 })
        .lean();
    }

    const [customFoldersDocs, workspaceFilesDocs, orgSettings] = await Promise.all([
      FileFolderModel.find({ createdBy: userId }).sort({ createdAt: 1 }).lean(),
      WorkspaceFileModel.find(isAdmin ? {} : { uploadedBy: userId })
        .populate("uploadedBy", "name email avatar")
        .sort({ createdAt: -1 })
        .lean(),
      getOrganizationSettingsData(),
    ]);

    const taskAttachmentFiles = accessibleTasks.flatMap((task) =>
      (task.attachments || []).map((att, idx) => {
        const sizeBytes = Number(att.fileSize || 0);
        const name = att.fileName || att.name || "Attachment";
        const type = att.fileType || att.mimeType || "Attachment";
        return {
          id: (att._id || att.id || `${task._id}-att-${idx}`).toString(),
          source: "task",
          name,
          type,
          sizeBytes,
          size: formatBytes(sizeBytes),
          date: att.uploadedAt || task.createdAt || new Date(),
          author: task.creator?.name || "Team Member",
          url: att.fileUrl || att.url || "",
          taskName: task.title || "Task Attachment",
          folder: classifyFileCategory(name, att.mimeType, att.fileType),
        };
      })
    );

    const directFiles = workspaceFilesDocs.map((wf) => ({
      id: wf._id.toString(),
      source: "workspace",
      fileId: wf.fileId || "",
      name: wf.name,
      type: wf.mimeType || wf.fileType || "Attachment",
      sizeBytes: Number(wf.sizeBytes || 0),
      size: formatBytes(wf.sizeBytes || 0),
      date: wf.createdAt || new Date(),
      author: wf.uploadedBy?.name || "You",
      url: wf.url,
      taskName: "Workspace Asset",
      folder: wf.folder && wf.folder !== "General" ? wf.folder : classifyFileCategory(wf.name, wf.mimeType, wf.fileType),
    }));

    const allFiles = [...directFiles, ...taskAttachmentFiles].sort(
      (a, b) => new Date(b.date) - new Date(a.date)
    );

    const folderMap = new Map();
    for (const sf of SYSTEM_FOLDERS) {
      folderMap.set(sf.name, {
        ...sf,
        filesCount: 0,
        sizeBytes: 0,
        size: "0 B",
      });
    }
    for (const cf of customFoldersDocs) {
      if (!folderMap.has(cf.name)) {
        folderMap.set(cf.name, {
          id: cf._id.toString(),
          name: cf.name,
          category: cf.category || "custom",
          isDefault: false,
          filesCount: 0,
          sizeBytes: 0,
          size: "0 B",
        });
      }
    }

    let totalBytes = 0;
    for (const f of allFiles) {
      totalBytes += Number(f.sizeBytes || 0);
      const target = folderMap.get(f.folder);
      if (target) {
        target.filesCount += 1;
        target.sizeBytes += Number(f.sizeBytes || 0);
        target.size = formatBytes(target.sizeBytes);
      }
    }

    const quotaBytes = Number(orgSettings?.storageQuotaBytes) || 50 * 1024 * 1024 * 1024;

    return res.status(200).json({
      success: true,
      files: allFiles,
      folders: Array.from(folderMap.values()),
      storage: {
        usedBytes: totalBytes,
        usedFormatted: formatBytes(totalBytes),
        quotaBytes,
        quotaFormatted: formatBytes(quotaBytes),
        totalFilesCount: allFiles.length,
        percentageUsed: Math.min(100, quotaBytes > 0 ? Math.round((totalBytes / quotaBytes) * 100) : 0),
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

/**
 * @desc    Create a persistent workspace file folder
 * @route   POST /api/files/folders
 * @access  Private
 */
export const createFileFolder = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Folder name is required",
      });
    }

    const existing = await FileFolderModel.findOne({
      name: { $regex: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      createdBy: req.user._id,
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Folder "${existing.name}" already exists`,
      });
    }

    const folder = await FileFolderModel.create({
      name,
      category: "custom",
      isDefault: false,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: `Folder "${folder.name}" created`,
      folder: {
        id: folder._id.toString(),
        name: folder.name,
        category: folder.category,
        isDefault: false,
        filesCount: 0,
        sizeBytes: 0,
        size: "0 B",
      },
    });
  } catch (error) {
    console.error("createFileFolder error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error creating folder",
    });
  }
};

/**
 * @desc    Upload workspace files to ImageKit and persist records in MongoDB
 * @route   POST /api/files/upload
 * @access  Private
 */
export const uploadWorkspaceFiles = async (req, res) => {
  try {
    const files =
      req.uploadedAttachments ||
      (req.files
        ? Array.isArray(req.files)
          ? req.files
          : Object.values(req.files).flat()
        : req.file
          ? [req.file]
          : []);

    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one file to upload.",
      });
    }

    const requestedFolder = String(req.body?.folder || "").trim();
    const createdFileIds = [];
    const savedRecords = [];

    try {
      for (const file of files) {
        const result = await uploadImage({
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: file.verifiedMimeType || file.mimetype,
          folder: MEDIA_FOLDERS.GENERAL,
          tags: ["workspace", req.user._id.toString()],
        });

        createdFileIds.push(result.fileId);

        const sizeBytes = Number(file.size || result.size || 0);
        const doc = await WorkspaceFileModel.create({
          name: file.originalname,
          url: result.url,
          fileId: result.fileId,
          mimeType: file.verifiedMimeType || file.mimetype,
          fileType: file.fileCategory || "document",
          sizeBytes,
          folder: requestedFolder || classifyFileCategory(file.originalname, file.verifiedMimeType || file.mimetype, file.fileCategory),
          uploadedBy: req.user._id,
        });

        savedRecords.push({
          id: doc._id.toString(),
          source: "workspace",
          fileId: doc.fileId,
          name: doc.name,
          type: doc.mimeType || doc.fileType,
          sizeBytes: doc.sizeBytes,
          size: formatBytes(doc.sizeBytes),
          date: doc.createdAt,
          author: req.user.name || "You",
          url: doc.url,
          taskName: "Workspace Asset",
          folder: doc.folder,
        });
      }

      await recordSystemAuditLog({
        actor: req.user,
        action: `uploaded ${savedRecords.length} workspace file(s)`,
        resource: savedRecords.map((f) => f.name).join(", "),
        category: "General",
      });

      return res.status(201).json({
        success: true,
        message: `${savedRecords.length} file(s) uploaded successfully`,
        files: savedRecords,
        data: savedRecords,
      });
    } catch (uploadError) {
      for (const fId of createdFileIds) {
        await safeCleanupFile(fId);
      }
      throw uploadError;
    }
  } catch (error) {
    console.error("uploadWorkspaceFiles error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to upload workspace files",
    });
  }
};

/**
 * @desc    Delete a persisted workspace file and clean up ImageKit asset
 * @route   DELETE /api/files/:id
 * @access  Private
 */
export const deleteWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid file ID format",
      });
    }

    const fileDoc = await WorkspaceFileModel.findById(id);
    if (!fileDoc) {
      return res.status(404).json({
        success: false,
        message: "File not found",
      });
    }

    const isOwner = fileDoc.uploadedBy?.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this file",
      });
    }

    await WorkspaceFileModel.findByIdAndDelete(id);
    if (fileDoc.fileId) {
      await safeCleanupFile(fileDoc.fileId);
    }

    return res.status(200).json({
      success: true,
      message: "File deleted successfully",
    });
  } catch (error) {
    console.error("deleteWorkspaceFile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting file",
    });
  }
};
