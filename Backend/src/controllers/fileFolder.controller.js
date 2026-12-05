import mongoose from "mongoose";
import FileFolderModel, { MAX_FOLDER_DEPTH } from "../models/fileFolder.model.js";
import WorkspaceFileModel from "../models/workspaceFile.model.js";
import FileVersionModel from "../models/fileVersion.model.js";
import FileActivityModel from "../models/fileActivity.model.js";
import ProjectModel from "../models/project.model.js";
import config from "../config/config.js";
import { sanitizeFolderName } from "../services/fileValidation.service.js";
import {
  resolveEffectivePermissions,
  resolveFolderAncestors,
  getAccessibleProjectsForUser,
  sanitizePermissionsPayload,
  validateShareTargets,
  toIdString,
} from "../services/filePermission.service.js";
import { cleanupUnreferencedWorkspaceFileIds } from "../services/fileStorage.service.js";
import { recordFileActivity } from "../services/fileActivity.service.js";
import {
  serializeFolder,
  findDuplicateSiblingFolder,
} from "../utils/fileSerializer.util.js";

const getTrashPurgeDate = () =>
  new Date(Date.now() + (Number(config.TRASH_RETENTION_DAYS) || 30) * 86400000);

/**
 * @desc    Create a folder (supports root, project, and nested folders)
 * @route   POST /api/files/folders
 * @access  Private
 */
export const createFileFolder = async (req, res) => {
  try {
    const {
      name: rawName,
      projectId = null,
      parentFolderId = null,
      color = "",
      description = "",
    } = req.body || {};

    const nameCheck = sanitizeFolderName(rawName);
    if (!nameCheck.valid) {
      return res.status(400).json({
        success: false,
        message: nameCheck.reason,
      });
    }

    let project = null;
    if (projectId && projectId !== "personal" && projectId !== "none") {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ success: false, message: "Invalid projectId format" });
      }
      project = await ProjectModel.findById(projectId).lean();
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }
    }

    let parentFolder = null;
    let ancestors = [];
    if (parentFolderId) {
      if (!mongoose.Types.ObjectId.isValid(parentFolderId)) {
        return res.status(400).json({ success: false, message: "Invalid parentFolderId format" });
      }
      parentFolder = await FileFolderModel.findById(parentFolderId).lean();
      if (!parentFolder || parentFolder.isDeleted) {
        return res.status(404).json({ success: false, message: "Parent folder not found" });
      }
      if (project && toIdString(parentFolder.project) !== project._id.toString()) {
        return res.status(400).json({
          success: false,
          message: "Parent folder belongs to a different project",
        });
      }
      if (!project && parentFolder.project) {
        project = await ProjectModel.findById(parentFolder.project).lean();
      }
      ancestors = [...(parentFolder.ancestors || []), parentFolder._id];
    }

    if (ancestors.length >= MAX_FOLDER_DEPTH) {
      return res.status(400).json({
        success: false,
        message: `Maximum nested folder depth (${MAX_FOLDER_DEPTH}) exceeded`,
      });
    }

    const ancestorDocs = parentFolder
      ? [...(await resolveFolderAncestors(parentFolder)), parentFolder]
      : [];

    const permCheck = await resolveEffectivePermissions({
      user: req.user,
      project,
      resource: parentFolder,
      ancestors: ancestorDocs,
    });

    if (!permCheck.allowed || !permCheck.permissions?.canCreateFolder) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to create folders here",
      });
    }

    const existing = await findDuplicateSiblingFolder({
      name: nameCheck.name,
      projectId: project ? project._id : null,
      parentFolderId: parentFolder ? parentFolder._id : null,
      userId: req.user._id,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Folder "${existing.name}" already exists in this location`,
      });
    }

    const folder = await FileFolderModel.create({
      name: nameCheck.name,
      project: project ? project._id : null,
      parentFolder: parentFolder ? parentFolder._id : null,
      ancestors,
      depth: ancestors.length,
      scope: project ? "project" : "personal",
      category: "custom",
      color: String(color || "").trim().slice(0, 32),
      description: String(description || "").trim().slice(0, 500),
      isDefault: false,
      createdBy: req.user._id,
      updatedBy: req.user._id,
      visibility: project ? "project_members" : "private",
    });

    await recordFileActivity({
      project,
      resourceType: "folder",
      folder,
      resourceName: folder.name,
      actor: req.user,
      action: "FOLDER_CREATED",
      details: `Created folder "${folder.name}"`,
    });

    const serialized = serializeFolder(folder, req.user._id, permCheck.permissions, {
      filesCount: 0,
      subfoldersCount: 0,
      sizeBytes: 0,
    });

    return res.status(201).json({
      success: true,
      message: `Folder "${folder.name}" created`,
      folder: serialized,
      data: serialized,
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
 * @desc    Get folder tree for move modal / sidebar hierarchy
 * @route   GET /api/files/folders/tree
 * @access  Private
 */
export const getFolderTree = async (req, res) => {
  try {
    const { projectId = null } = req.query || {};
    const { projectIds, projectMap } = await getAccessibleProjectsForUser(req.user);

    const query = { isDeleted: { $ne: true } };
    if (projectId && projectId !== "personal" && projectId !== "none") {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ success: false, message: "Invalid projectId format" });
      }
      const project = projectMap.get(projectId) || (await ProjectModel.findById(projectId).lean());
      if (!project) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }
      const perm = await resolveEffectivePermissions({ user: req.user, project });
      if (!perm.allowed) {
        return res.status(403).json({ success: false, message: "Access denied" });
      }
      query.project = projectId;
    } else if (projectId === "personal") {
      query.project = null;
      query.createdBy = req.user._id;
    } else {
      query.$or = [
        { project: null, createdBy: req.user._id },
        ...(projectIds.length > 0 ? [{ project: { $in: projectIds } }] : []),
      ];
    }

    const folders = await FileFolderModel.find(query)
      .select("name project parentFolder ancestors depth visibility createdBy roleOverrides sharedWith inheritParentPermissions")
      .sort({ depth: 1, normalizedName: 1 })
      .limit(500)
      .lean();

    const authorized = [];
    for (const f of folders) {
      const pid = toIdString(f.project);
      const proj = pid ? projectMap.get(pid) : null;
      const perm = await resolveEffectivePermissions({ user: req.user, project: proj, resource: f });
      if (perm.allowed) {
        authorized.push({
          id: f._id.toString(),
          name: f.name,
          projectId: pid || null,
          parentFolderId: toIdString(f.parentFolder) || null,
          ancestors: (f.ancestors || []).map((a) => toIdString(a)),
          depth: Number(f.depth || 0),
          canUpload: Boolean(perm.permissions.canUpload),
        });
      }
    }

    return res.status(200).json({
      success: true,
      folders: authorized,
      data: authorized,
    });
  } catch (error) {
    console.error("getFolderTree error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error loading folder tree",
    });
  }
};

/**
 * @desc    Get single folder details
 * @route   GET /api/files/folders/:folderId
 * @access  Private
 */
export const getFolderDetails = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId)
      .populate("createdBy", "name email avatar")
      .populate("project", "name key color themeColor owner manager members")
      .lean();

    if (!folder) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const ancestors = await resolveFolderAncestors(folder);
    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
      ancestors,
    });

    if (!permRes.allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this folder",
      });
    }

    const [filesCount, subfoldersCount] = await Promise.all([
      WorkspaceFileModel.countDocuments({ folderId: folder._id, isDeleted: { $ne: true } }),
      FileFolderModel.countDocuments({ parentFolder: folder._id, isDeleted: { $ne: true } }),
    ]);

    const serialized = serializeFolder(folder, req.user._id, permRes.permissions, {
      filesCount,
      subfoldersCount,
      sizeBytes: 0,
    });

    return res.status(200).json({
      success: true,
      folder: serialized,
      data: serialized,
      permissions: permRes.permissions,
    });
  } catch (error) {
    console.error("getFolderDetails error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error fetching folder details",
    });
  }
};

/**
 * @desc    Rename a folder
 * @route   PATCH /api/files/folders/:folderId/rename
 * @access  Private
 */
export const renameFolder = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const nameCheck = sanitizeFolderName(req.body?.name);
    if (!nameCheck.valid) {
      return res.status(400).json({ success: false, message: nameCheck.reason });
    }

    const folder = await FileFolderModel.findById(folderId).populate(
      "project",
      "name owner manager members"
    );
    if (!folder || folder.isDeleted) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    if (!permRes.allowed || !permRes.permissions?.canRename) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to rename this folder",
      });
    }

    const dup = await findDuplicateSiblingFolder({
      name: nameCheck.name,
      projectId: folder.project ? folder.project._id : null,
      parentFolderId: folder.parentFolder || null,
      userId: folder.createdBy,
      excludeFolderId: folder._id,
    });

    if (dup) {
      return res.status(409).json({
        success: false,
        message: `Folder "${dup.name}" already exists in this location`,
      });
    }

    const oldName = folder.name;
    folder.name = nameCheck.name;
    folder.updatedBy = req.user._id;
    await folder.save();

    // Update legacy folder label on direct children files
    await WorkspaceFileModel.updateMany(
      { folderId: folder._id },
      { $set: { folder: folder.name } }
    );

    await recordFileActivity({
      project: folder.project,
      resourceType: "folder",
      folder,
      resourceName: folder.name,
      actor: req.user,
      action: "FOLDER_RENAMED",
      details: `Renamed folder "${oldName}" to "${folder.name}"`,
      metadata: { oldName, newName: folder.name },
    });

    const serialized = serializeFolder(folder, req.user._id, permRes.permissions);

    return res.status(200).json({
      success: true,
      message: "Folder renamed successfully",
      folder: serialized,
      data: serialized,
    });
  } catch (error) {
    console.error("renameFolder error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error renaming folder",
    });
  }
};

/**
 * @desc    Move a folder (blocks cycles, self-move, descendant-move, and cross-project moves)
 * @route   PATCH /api/files/folders/:folderId/move
 * @access  Private
 */
export const moveFolder = async (req, res) => {
  try {
    const { folderId } = req.params;
    const { targetParentFolderId = null } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId).populate(
      "project",
      "name owner manager members"
    );
    if (!folder || folder.isDeleted) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    if (!permRes.allowed || !permRes.permissions?.canMove) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to move this folder",
      });
    }

    if (targetParentFolderId && targetParentFolderId.toString() === folder._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "Cannot move a folder into itself",
      });
    }

    let targetParent = null;
    let newAncestors = [];
    if (targetParentFolderId) {
      if (!mongoose.Types.ObjectId.isValid(targetParentFolderId)) {
        return res.status(400).json({ success: false, message: "Invalid targetParentFolderId format" });
      }
      targetParent = await FileFolderModel.findById(targetParentFolderId).lean();
      if (!targetParent || targetParent.isDeleted) {
        return res.status(404).json({ success: false, message: "Destination folder not found" });
      }
      if (toIdString(targetParent.project) !== toIdString(folder.project)) {
        return res.status(400).json({
          success: false,
          message: "Cannot move folders across different projects or workspaces",
        });
      }
      const isDescendant = (targetParent.ancestors || []).some(
        (ancId) => ancId.toString() === folder._id.toString()
      );
      if (isDescendant) {
        return res.status(400).json({
          success: false,
          message: "Cannot move a folder into one of its subfolders",
        });
      }

      const targetPerm = await resolveEffectivePermissions({
        user: req.user,
        project: folder.project,
        resource: targetParent,
      });
      if (!targetPerm.allowed || !targetPerm.permissions?.canCreateFolder) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to move folders into that destination",
        });
      }

      newAncestors = [...(targetParent.ancestors || []), targetParent._id];
    }

    // Enforce max nesting depth across entire moved subtree
    const descendants = await FileFolderModel.find({ ancestors: folder._id }).lean();
    const maxRelativeDepth = descendants.reduce(
      (max, d) => Math.max(max, Number(d.depth || 0) - Number(folder.depth || 0)),
      0
    );
    if (newAncestors.length + maxRelativeDepth >= MAX_FOLDER_DEPTH) {
      return res.status(400).json({
        success: false,
        message: `Move would exceed maximum folder nesting depth (${MAX_FOLDER_DEPTH})`,
      });
    }

    const dup = await findDuplicateSiblingFolder({
      name: folder.name,
      projectId: folder.project ? folder.project._id : null,
      parentFolderId: targetParent ? targetParent._id : null,
      userId: folder.createdBy,
      excludeFolderId: folder._id,
    });
    if (dup) {
      return res.status(409).json({
        success: false,
        message: `A folder named "${folder.name}" already exists in the destination`,
      });
    }

    const oldDepth = Number(folder.depth || 0);
    const newDepth = newAncestors.length;
    const oldPrefixLen = oldDepth;

    folder.parentFolder = targetParent ? targetParent._id : null;
    folder.ancestors = newAncestors;
    folder.depth = newDepth;
    folder.updatedBy = req.user._id;
    await folder.save();

    // Update ancestors and depth on all descendants
    if (descendants.length > 0) {
      await Promise.all(
        descendants.map((desc) => {
          const tailAncestors = (desc.ancestors || []).slice(oldPrefixLen);
          const updatedAncestors = [...newAncestors, ...tailAncestors];
          return FileFolderModel.updateOne(
            { _id: desc._id },
            {
              $set: {
                ancestors: updatedAncestors,
                depth: updatedAncestors.length,
              },
            }
          );
        })
      );
    }

    await recordFileActivity({
      project: folder.project,
      resourceType: "folder",
      folder,
      resourceName: folder.name,
      actor: req.user,
      action: "FOLDER_MOVED",
      details: `Moved folder "${folder.name}" to ${targetParent ? targetParent.name : "Root"}`,
    });

    const serialized = serializeFolder(folder, req.user._id, permRes.permissions);

    return res.status(200).json({
      success: true,
      message: "Folder moved successfully",
      folder: serialized,
      data: serialized,
    });
  } catch (error) {
    console.error("moveFolder error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error moving folder",
    });
  }
};

/**
 * @desc    Soft-delete a folder and safely cascade soft-deletion to active children
 * @route   DELETE /api/files/folders/:folderId
 * @access  Private
 */
export const deleteFolder = async (req, res) => {
  try {
    const { folderId } = req.params;
    const reason = String(req.body?.reason || req.query?.reason || "").trim().slice(0, 500);

    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId).populate(
      "project",
      "name owner manager members"
    );
    if (!folder) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    if (!permRes.allowed || !permRes.permissions?.canDelete) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this folder",
      });
    }

    if (folder.isDeleted) {
      return res.status(200).json({
        success: true,
        message: "Folder is already in Trash",
      });
    }

    const now = new Date();
    const purgeAfter = getTrashPurgeDate();
    const descendantFolders = await FileFolderModel.find({
      ancestors: folder._id,
      isDeleted: { $ne: true },
    })
      .select("_id")
      .lean();
    const descFolderIds = descendantFolders.map((d) => d._id);

    await Promise.all([
      FileFolderModel.updateOne(
        { _id: folder._id },
        {
          $set: {
            isDeleted: true,
            deletedAt: now,
            deletedBy: req.user._id,
            deletedReason: reason,
            trashedWithParent: false,
            purgeAfter,
          },
        }
      ),
      ...(descFolderIds.length > 0
        ? [
            FileFolderModel.updateMany(
              { _id: { $in: descFolderIds } },
              {
                $set: {
                  isDeleted: true,
                  deletedAt: now,
                  deletedBy: req.user._id,
                  deletedReason: reason,
                  trashedWithParent: true,
                  purgeAfter,
                },
              }
            ),
          ]
        : []),
      WorkspaceFileModel.updateMany(
        { folderId: { $in: [folder._id, ...descFolderIds] }, isDeleted: { $ne: true } },
        {
          $set: {
            isDeleted: true,
            deletedAt: now,
            deletedBy: req.user._id,
            deletedReason: reason,
            trashedWithParent: true,
            purgeAfter,
          },
        }
      ),
    ]);

    await recordFileActivity({
      project: folder.project,
      resourceType: "folder",
      folder,
      resourceName: folder.name,
      actor: req.user,
      action: "FOLDER_TRASHED",
      details: `Moved folder "${folder.name}" and ${descFolderIds.length} subfolder(s) to Trash`,
    });

    return res.status(200).json({
      success: true,
      message: `Folder "${folder.name}" moved to Trash`,
    });
  } catch (error) {
    console.error("deleteFolder error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error deleting folder",
    });
  }
};

/**
 * @desc    Restore a soft-deleted folder and its cascade-trashed descendants
 * @route   POST /api/files/folders/:folderId/restore
 * @access  Private
 */
export const restoreFolder = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId).populate(
      "project",
      "name owner manager members"
    );
    if (!folder || !folder.isDeleted) {
      return res.status(404).json({ success: false, message: "Trashed folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    const isDeleter = toIdString(folder.deletedBy) === req.user._id.toString();

    if (!permRes.allowed || (!permRes.permissions?.canRestore && !isDeleter)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to restore this folder",
      });
    }

    // If parent folder is deleted or missing, restore cleanly to project/personal root
    let newAncestors = folder.ancestors || [];
    let parentReset = false;
    if (folder.parentFolder) {
      const parentDoc = await FileFolderModel.findById(folder.parentFolder).lean();
      if (!parentDoc || parentDoc.isDeleted) {
        folder.parentFolder = null;
        folder.ancestors = [];
        folder.depth = 0;
        newAncestors = [];
        parentReset = true;
      }
    }

    const dup = await findDuplicateSiblingFolder({
      name: folder.name,
      projectId: folder.project ? folder.project._id : null,
      parentFolderId: folder.parentFolder || null,
      userId: folder.createdBy,
      excludeFolderId: folder._id,
    });
    if (dup) {
      folder.name = `${folder.name} (Restored)`;
    }

    folder.isDeleted = false;
    folder.deletedAt = null;
    folder.deletedBy = null;
    folder.deletedReason = "";
    folder.trashedWithParent = false;
    folder.purgeAfter = null;
    await folder.save();

    const cascadeDescFolders = await FileFolderModel.find({
      ancestors: folder._id,
      isDeleted: true,
      trashedWithParent: true,
    }).lean();
    const cascadeFolderIds = cascadeDescFolders.map((d) => d._id);

    if (parentReset && cascadeDescFolders.length > 0) {
      await Promise.all(
        cascadeDescFolders.map((desc) => {
          const idx = (desc.ancestors || []).findIndex(
            (a) => a.toString() === folder._id.toString()
          );
          const trimmedAncestors = idx >= 0 ? (desc.ancestors || []).slice(idx) : [folder._id];
          return FileFolderModel.updateOne(
            { _id: desc._id },
            {
              $set: {
                ancestors: trimmedAncestors,
                depth: trimmedAncestors.length,
                isDeleted: false,
                deletedAt: null,
                deletedBy: null,
                deletedReason: "",
                trashedWithParent: false,
                purgeAfter: null,
              },
            }
          );
        })
      );
    } else if (cascadeFolderIds.length > 0) {
      await FileFolderModel.updateMany(
        { _id: { $in: cascadeFolderIds } },
        {
          $set: {
            isDeleted: false,
            deletedAt: null,
            deletedBy: null,
            deletedReason: "",
            trashedWithParent: false,
            purgeAfter: null,
          },
        }
      );
    }

    await WorkspaceFileModel.updateMany(
      {
        folderId: { $in: [folder._id, ...cascadeFolderIds] },
        isDeleted: true,
        trashedWithParent: true,
      },
      {
        $set: {
          isDeleted: false,
          deletedAt: null,
          deletedBy: null,
          deletedReason: "",
          trashedWithParent: false,
          purgeAfter: null,
        },
      }
    );

    await recordFileActivity({
      project: folder.project,
      resourceType: "folder",
      folder,
      resourceName: folder.name,
      actor: req.user,
      action: "FOLDER_RESTORED",
      details: `Restored folder "${folder.name}" from Trash`,
    });

    const serialized = serializeFolder(folder, req.user._id, permRes.permissions);

    return res.status(200).json({
      success: true,
      message: `Folder "${folder.name}" restored successfully`,
      folder: serialized,
      data: serialized,
    });
  } catch (error) {
    console.error("restoreFolder error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error restoring folder",
    });
  }
};

/**
 * @desc    Permanently delete a folder, its subfolders, and all contained files + ImageKit assets
 * @route   DELETE /api/files/folders/:folderId/permanent
 * @access  Private
 */
export const permanentlyDeleteFolder = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId).populate(
      "project",
      "name owner manager members"
    );
    if (!folder) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    const canPermDelete =
      req.user.role === "admin" ||
      permRes.projectRole === "Owner" ||
      permRes.projectRole === "Admin" ||
      permRes.projectRole === "PersonalOwner" ||
      (permRes.permissions?.canDelete && toIdString(folder.createdBy) === req.user._id.toString());

    if (!permRes.allowed || !canPermDelete) {
      return res.status(403).json({
        success: false,
        message: "Only project owners/admins or authorized folder owners can permanently delete folders",
      });
    }

    const descFolders = await FileFolderModel.find({ ancestors: folder._id }).select("_id").lean();
    const allFolderIds = [folder._id, ...descFolders.map((d) => d._id)];

    const containedFiles = await WorkspaceFileModel.find({ folderId: { $in: allFolderIds } })
      .select("_id fileId storageFileId")
      .lean();
    const containedFileIds = containedFiles.map((f) => f._id);

    const versions =
      containedFileIds.length > 0
        ? await FileVersionModel.find({ file: { $in: containedFileIds } })
            .select("storageFileId")
            .lean()
        : [];

    const ikFileIds = [
      ...containedFiles.map((f) => f.storageFileId || f.fileId),
      ...versions.map((v) => v.storageFileId),
    ].filter(Boolean);

    await Promise.all([
      FileFolderModel.deleteMany({ _id: { $in: allFolderIds } }),
      ...(containedFileIds.length > 0
        ? [
            WorkspaceFileModel.deleteMany({ _id: { $in: containedFileIds } }),
            FileVersionModel.deleteMany({ file: { $in: containedFileIds } }),
          ]
        : []),
    ]);

    await cleanupUnreferencedWorkspaceFileIds(ikFileIds);

    await recordFileActivity({
      project: folder.project,
      resourceType: "folder",
      folder: folder._id,
      resourceName: folder.name,
      actor: req.user,
      action: "FOLDER_PERMANENTLY_DELETED",
      details: `Permanently deleted folder "${folder.name}" (${allFolderIds.length} folder(s), ${containedFileIds.length} file(s))`,
    });

    return res.status(200).json({
      success: true,
      message: `Folder "${folder.name}" permanently deleted`,
    });
  } catch (error) {
    console.error("permanentlyDeleteFolder error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error permanently deleting folder",
    });
  }
};

/**
 * @desc    Toggle star/unstar for a folder
 * @route   POST /api/files/folders/:folderId/star
 * @access  Private
 */
export const toggleStarFolder = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId).populate(
      "project",
      "name owner manager members"
    );
    if (!folder || folder.isDeleted) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    if (!permRes.allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this folder",
      });
    }

    const uid = req.user._id.toString();
    const currentlyStarred = (folder.starredBy || []).some((s) => s.toString() === uid);
    if (currentlyStarred) {
      folder.starredBy = (folder.starredBy || []).filter((s) => s.toString() !== uid);
    } else {
      folder.starredBy = [...(folder.starredBy || []), req.user._id];
    }
    await folder.save();

    await recordFileActivity({
      project: folder.project,
      resourceType: "folder",
      folder,
      resourceName: folder.name,
      actor: req.user,
      action: currentlyStarred ? "RESOURCE_UNSTARRED" : "RESOURCE_STARRED",
      details: `${currentlyStarred ? "Unstarred" : "Starred"} folder "${folder.name}"`,
    });

    return res.status(200).json({
      success: true,
      isStarred: !currentlyStarred,
      message: currentlyStarred ? "Removed from Starred" : "Added to Starred",
    });
  } catch (error) {
    console.error("toggleStarFolder error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating folder starred status",
    });
  }
};

/**
 * @desc    Get folder permissions & sharing settings
 * @route   GET /api/files/folders/:folderId/permissions
 * @access  Private
 */
export const getFolderPermissions = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId)
      .populate("project", "name owner manager members")
      .populate("sharedWith.user", "name email avatar jobTitle")
      .lean();

    if (!folder) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    if (!permRes.allowed) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this folder",
      });
    }

    return res.status(200).json({
      success: true,
      visibility: folder.visibility,
      inheritParentPermissions: folder.inheritParentPermissions !== false,
      roleOverrides: folder.roleOverrides || [],
      sharedWith: folder.sharedWith || [],
      effectivePermissions: permRes.permissions,
    });
  } catch (error) {
    console.error("getFolderPermissions error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error loading folder permissions",
    });
  }
};

/**
 * @desc    Update folder permissions & sharing (enforces eligible project member validation)
 * @route   PATCH /api/files/folders/:folderId/permissions
 * @access  Private
 */
export const updateFolderPermissions = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId).populate(
      "project",
      "name owner manager members"
    );
    if (!folder || folder.isDeleted) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    if (!permRes.allowed || (!permRes.permissions?.canManagePermissions && !permRes.permissions?.canShare)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage permissions or share this folder",
      });
    }

    const { visibility, inheritParentPermissions, roleOverrides, sharedWith } = req.body || {};

    if (visibility !== undefined) {
      if (!["project_members", "restricted", "private"].includes(visibility)) {
        return res.status(400).json({ success: false, message: "Invalid visibility setting" });
      }
      if (!folder.project && visibility === "project_members") {
        return res.status(400).json({
          success: false,
          message: "Personal folders cannot use project_members visibility",
        });
      }
      folder.visibility = visibility;
    }

    if (typeof inheritParentPermissions === "boolean") {
      folder.inheritParentPermissions = inheritParentPermissions;
    }

    if (Array.isArray(roleOverrides)) {
      if (!permRes.permissions?.canManagePermissions) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to modify role permission overrides",
        });
      }
      const validRoles = new Set(["Owner", "Admin", "Member", "Viewer"]);
      folder.roleOverrides = roleOverrides
        .filter((r) => r && validRoles.has(r.projectRole) && r.projectRole !== "Owner")
        .map((r) => ({
          projectRole: r.projectRole,
          permissions: sanitizePermissionsPayload(r.permissions),
        }));
    }

    if (Array.isArray(sharedWith)) {
      const targetIds = sharedWith
        .map((s) => toIdString(s?.user || s?.userId))
        .filter((id) => mongoose.Types.ObjectId.isValid(id));

      if (folder.project) {
        const validation = validateShareTargets(targetIds, folder.project);
        if (!validation.valid) {
          return res.status(400).json({
            success: false,
            message: "Project folders can only be shared with eligible members of the same project",
          });
        }
      }

      folder.sharedWith = sharedWith
        .filter((s) => mongoose.Types.ObjectId.isValid(toIdString(s?.user || s?.userId)))
        .map((s) => ({
          user: toIdString(s.user || s.userId),
          permissions: {
            canView: true,
            ...sanitizePermissionsPayload(s.permissions),
          },
          addedBy: req.user._id,
          addedAt: new Date(),
        }));
    }

    folder.updatedBy = req.user._id;
    await folder.save();

    await recordFileActivity({
      project: folder.project,
      resourceType: "folder",
      folder,
      resourceName: folder.name,
      actor: req.user,
      action: "PERMISSIONS_CHANGED",
      details: `Updated sharing/permissions on folder "${folder.name}"`,
    });

    const populated = await FileFolderModel.findById(folder._id)
      .populate("sharedWith.user", "name email avatar jobTitle")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Folder permissions updated",
      visibility: populated.visibility,
      inheritParentPermissions: populated.inheritParentPermissions,
      roleOverrides: populated.roleOverrides,
      sharedWith: populated.sharedWith,
    });
  } catch (error) {
    console.error("updateFolderPermissions error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating folder permissions",
    });
  }
};

/**
 * @desc    Get activity logs for a folder
 * @route   GET /api/files/folders/:folderId/activity
 * @access  Private
 */
export const getFolderActivity = async (req, res) => {
  try {
    const { folderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(folderId)) {
      return res.status(400).json({ success: false, message: "Invalid folder ID format" });
    }

    const folder = await FileFolderModel.findById(folderId)
      .populate("project", "name owner manager members")
      .lean();
    if (!folder) {
      return res.status(404).json({ success: false, message: "Folder not found" });
    }

    const perm = await resolveEffectivePermissions({
      user: req.user,
      project: folder.project,
      resource: folder,
    });
    if (!perm.allowed) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const activities = await FileActivityModel.find({ folder: folderId })
      .populate("actor", "name email avatar")
      .sort({ timestamp: -1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      success: true,
      activities,
      data: activities,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error fetching folder activity",
    });
  }
};

export default {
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
};
