import mongoose from "mongoose";
import FileFolderModel from "../models/fileFolder.model.js";
import ProjectModel from "../models/project.model.js";
import { canViewProject, buildPersonalProjectQuery } from "./policy.service.js";

export const PERMISSION_KEYS = Object.freeze([
  "canView",
  "canUpload",
  "canCreateFolder",
  "canEdit",
  "canRename",
  "canMove",
  "canDelete",
  "canDownload",
  "canShare",
  "canRestore",
  "canManagePermissions",
]);

export const ALL_TRUE_PERMISSIONS = Object.freeze(
  PERMISSION_KEYS.reduce((acc, k) => ({ ...acc, [k]: true }), {})
);

export const ALL_FALSE_PERMISSIONS = Object.freeze(
  PERMISSION_KEYS.reduce((acc, k) => ({ ...acc, [k]: false }), {})
);

export const toIdString = (val) => {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (val._id) return val._id.toString();
  if (val.id) return val.id.toString();
  return val.toString();
};

/**
 * Determine canonical project role for user within a project.
 * Returns null if user is not a member of the project (unless platform admin).
 */
export const getUserProjectRole = (project, user) => {
  if (!user) return null;
  if (user.role === "admin") return "PlatformAdmin";
  if (!project) return null;

  const uid = toIdString(user);
  if (!uid) return null;

  const ownerId = toIdString(project.owner);
  const managerId = toIdString(project.manager);
  if (ownerId === uid || managerId === uid) return "Owner";

  if (Array.isArray(project.members)) {
    const member = project.members.find((m) => {
      const mUid = toIdString(m.user || m._id || m.id || m);
      return mUid === uid;
    });
    if (!member) return null;
    const raw = String(member.role || "Member").trim().toLowerCase();
    if (raw === "owner") return "Owner";
    if (raw === "admin") return "Admin";
    if (raw === "viewer") return "Viewer";
    return "Member";
  }

  if (canViewProject(project, user)) {
    return "Member";
  }

  return null;
};

/**
 * Default permission baseline per project role.
 */
export const getDefaultPermissionsForRole = (
  projectRole,
  { isOwnerOrCreator = false } = {}
) => {
  if (projectRole === "PlatformAdmin" || projectRole === "Owner" || projectRole === "Admin") {
    return { ...ALL_TRUE_PERMISSIONS };
  }

  if (projectRole === "Member") {
    return {
      canView: true,
      canUpload: true,
      canCreateFolder: true,
      canEdit: Boolean(isOwnerOrCreator),
      canRename: Boolean(isOwnerOrCreator),
      canMove: Boolean(isOwnerOrCreator),
      canDelete: false, // Contributor deletes only when explicitly permitted
      canDownload: true,
      canShare: false,
      canRestore: false,
      canManagePermissions: false,
    };
  }

  if (projectRole === "Viewer") {
    return {
      canView: true,
      canUpload: false,
      canCreateFolder: false,
      canEdit: false,
      canRename: false,
      canMove: false,
      canDelete: false,
      canDownload: false, // Viewer downloads only when download permission is granted
      canShare: false,
      canRestore: false,
      canManagePermissions: false,
    };
  }

  return { ...ALL_FALSE_PERMISSIONS };
};

const applyPermissionPatch = (target, patch) => {
  if (!patch || typeof patch !== "object") return;
  for (const key of PERMISSION_KEYS) {
    if (typeof patch[key] === "boolean") {
      target[key] = patch[key];
    }
  }
};

export const sanitizePermissionsPayload = (input = {}) => {
  const out = {};
  if (!input || typeof input !== "object") return out;
  for (const key of PERMISSION_KEYS) {
    if (typeof input[key] === "boolean") {
      out[key] = input[key];
    }
  }
  return out;
};

/**
 * Resolves ordered ancestor folder documents (from root down to immediate parent).
 */
export const resolveFolderAncestors = async (folderOrParentId) => {
  if (!folderOrParentId) return [];

  let startFolderId = null;
  if (typeof folderOrParentId === "object" && folderOrParentId._id) {
    if (Array.isArray(folderOrParentId.ancestors) && folderOrParentId.ancestors.length > 0) {
      const docs = await FileFolderModel.find({
        _id: { $in: folderOrParentId.ancestors },
      }).lean();
      const map = new Map(docs.map((d) => [d._id.toString(), d]));
      return folderOrParentId.ancestors
        .map((id) => map.get(id.toString()))
        .filter(Boolean);
    }
    startFolderId = folderOrParentId.parentFolder;
  } else if (mongoose.Types.ObjectId.isValid(folderOrParentId)) {
    startFolderId = folderOrParentId;
  }

  if (!startFolderId) return [];

  const chain = [];
  const visited = new Set();
  let currentId = startFolderId.toString();

  while (currentId && !visited.has(currentId) && chain.length < 25) {
    visited.add(currentId);
    const folder = await FileFolderModel.findById(currentId).lean();
    if (!folder) break;
    chain.unshift(folder);
    currentId = folder.parentFolder ? folder.parentFolder.toString() : null;
  }

  return chain;
};

/**
 * Resolves effective permissions for a user on a folder, file, or project root workspace.
 */
export const resolveEffectivePermissions = async ({
  user,
  project = null,
  resource = null,
  ancestors = null,
}) => {
  if (!user) {
    return {
      allowed: false,
      projectRole: null,
      permissions: { ...ALL_FALSE_PERMISSIONS },
    };
  }

  const uid = toIdString(user);

  // Platform admin has full system access
  if (user.role === "admin") {
    return {
      allowed: true,
      projectRole: "PlatformAdmin",
      permissions: { ...ALL_TRUE_PERMISSIONS },
    };
  }

  // Resolve ancestor chain if not provided
  let resolvedAncestors = ancestors;
  if (!resolvedAncestors) {
    if (resource?.folderId) {
      const parentDoc = await FileFolderModel.findById(resource.folderId).lean();
      resolvedAncestors = parentDoc
        ? [...(await resolveFolderAncestors(parentDoc)), parentDoc]
        : [];
    } else if (resource?.parentFolder) {
      resolvedAncestors = await resolveFolderAncestors(resource);
    } else {
      resolvedAncestors = [];
    }
  }

  // Case 1: Personal workspace resource (no project association)
  const resourceProjectId = toIdString(resource?.project || project);
  if (!resourceProjectId) {
    // Root personal workspace check (no target resource)
    if (!resource) {
      return {
        allowed: true,
        projectRole: "PersonalOwner",
        permissions: { ...ALL_TRUE_PERMISSIONS },
      };
    }

    const ownerId = toIdString(resource.uploadedBy || resource.createdBy);
    if (ownerId === uid) {
      return {
        allowed: true,
        projectRole: "PersonalOwner",
        permissions: { ...ALL_TRUE_PERMISSIONS },
      };
    }

    // Check sharedWith on ancestors (when inheriting) and target resource
    const perms = { ...ALL_FALSE_PERMISSIONS };
    const chain = resource.inheritParentPermissions !== false
      ? [...resolvedAncestors, resource]
      : [resource];

    let hasShareGrant = false;
    for (const node of chain) {
      const sharedEntry = (node.sharedWith || []).find(
        (s) => toIdString(s.user) === uid
      );
      if (sharedEntry) {
        hasShareGrant = true;
        applyPermissionPatch(perms, sharedEntry.permissions);
        if (perms.canView !== false) {
          perms.canView = true;
        }
      }
    }

    return {
      allowed: Boolean(hasShareGrant && perms.canView),
      projectRole: hasShareGrant ? "SharedUser" : null,
      permissions: hasShareGrant ? perms : { ...ALL_FALSE_PERMISSIONS },
    };
  }

  // Case 2: Project workspace resource
  let projectDoc = project;
  if (!projectDoc || !projectDoc.members) {
    projectDoc = await ProjectModel.findById(resourceProjectId)
      .select("owner manager members name")
      .lean();
  }

  if (!projectDoc) {
    return {
      allowed: false,
      projectRole: null,
      permissions: { ...ALL_FALSE_PERMISSIONS },
    };
  }

  const projectRole = getUserProjectRole(projectDoc, user);
  if (!projectRole) {
    return {
      allowed: false,
      projectRole: null,
      permissions: { ...ALL_FALSE_PERMISSIONS },
    };
  }

  const isPrivilegedManager = projectRole === "Owner" || projectRole === "Admin";
  const creatorId = resource ? toIdString(resource.uploadedBy || resource.createdBy) : "";
  const isOwnerOrCreator = Boolean(creatorId && creatorId === uid);

  const effectivePerms = getDefaultPermissionsForRole(projectRole, { isOwnerOrCreator });

  if (!resource && resolvedAncestors.length === 0) {
    return {
      allowed: effectivePerms.canView,
      projectRole,
      permissions: effectivePerms,
    };
  }

  const nodesToEvaluate = [];
  if (!resource || resource.inheritParentPermissions !== false) {
    nodesToEvaluate.push(...resolvedAncestors);
  } else {
    // Even if inheritance of permissive overrides is disabled, restricted parent visibility cannot be bypassed
    for (const anc of resolvedAncestors) {
      if (anc.visibility === "restricted" && !isPrivilegedManager) {
        const ancCreator = toIdString(anc.createdBy);
        const ancShared = (anc.sharedWith || []).some((s) => toIdString(s.user) === uid);
        const ancRoleAllow = (anc.roleOverrides || []).some(
          (r) => r.projectRole === projectRole && r.permissions?.canView === true
        );
        if (ancCreator !== uid && !ancShared && !ancRoleAllow) {
          return {
            allowed: false,
            projectRole,
            permissions: { ...ALL_FALSE_PERMISSIONS },
          };
        }
      }
    }
  }

  if (resource) {
    nodesToEvaluate.push(resource);
  }

  for (const node of nodesToEvaluate) {
    const nodeCreatorId = toIdString(node.uploadedBy || node.createdBy);
    const matchingRoleOverride = (node.roleOverrides || []).find(
      (r) => r.projectRole === projectRole
    );
    const matchingSharedEntry = (node.sharedWith || []).find(
      (s) => toIdString(s.user) === uid
    );

    if (node.visibility === "restricted" && !isPrivilegedManager) {
      const explicitlyPermitted =
        nodeCreatorId === uid ||
        Boolean(matchingSharedEntry && matchingSharedEntry.permissions?.canView !== false) ||
        Boolean(matchingRoleOverride && matchingRoleOverride.permissions?.canView === true);

      if (!explicitlyPermitted) {
        return {
          allowed: false,
          projectRole,
          permissions: { ...ALL_FALSE_PERMISSIONS },
        };
      }
    }

    if (node.visibility === "private" && !isPrivilegedManager && nodeCreatorId !== uid && !matchingSharedEntry) {
      return {
        allowed: false,
        projectRole,
        permissions: { ...ALL_FALSE_PERMISSIONS },
      };
    }

    if (matchingRoleOverride?.permissions) {
      applyPermissionPatch(effectivePerms, matchingRoleOverride.permissions);
    }

    if (matchingSharedEntry?.permissions) {
      applyPermissionPatch(effectivePerms, matchingSharedEntry.permissions);
      if (matchingSharedEntry.permissions.canView !== false) {
        effectivePerms.canView = true;
      }
    }
  }

  // Project Owners & Admins always keep management & view rights on project files
  if (isPrivilegedManager) {
    return {
      allowed: true,
      projectRole,
      permissions: { ...ALL_TRUE_PERMISSIONS },
    };
  }

  return {
    allowed: Boolean(effectivePerms.canView),
    projectRole,
    permissions: effectivePerms,
  };
};

/**
 * Fetches all accessible project documents (and ID map) for the current user.
 */
export const getAccessibleProjectsForUser = async (user) => {
  const query = user?.role === "admin" ? {} : buildPersonalProjectQuery(user);
  const projects = await ProjectModel.find(query)
    .select("name key color themeColor status category owner manager members")
    .lean();
  const projectMap = new Map(projects.map((p) => [p._id.toString(), p]));
  return {
    projects,
    projectIds: projects.map((p) => p._id),
    projectMap,
  };
};

/**
 * Checks whether target users are eligible to receive shares on a resource.
 * Project resources can ONLY be shared with active members/owners/managers of that project.
 */
export const validateShareTargets = (targetUserIds = [], project = null) => {
  if (!project) return { valid: true, invalidUserIds: [] };

  const eligibleSet = new Set(
    [
      toIdString(project.owner),
      toIdString(project.manager),
      ...(project.members || []).map((m) => toIdString(m.user || m._id || m.id || m)),
    ].filter(Boolean)
  );

  const invalidUserIds = targetUserIds.filter((uid) => !eligibleSet.has(toIdString(uid)));
  return {
    valid: invalidUserIds.length === 0,
    invalidUserIds,
  };
};

export default {
  PERMISSION_KEYS,
  ALL_TRUE_PERMISSIONS,
  ALL_FALSE_PERMISSIONS,
  toIdString,
  getUserProjectRole,
  getDefaultPermissionsForRole,
  sanitizePermissionsPayload,
  resolveFolderAncestors,
  resolveEffectivePermissions,
  getAccessibleProjectsForUser,
  validateShareTargets,
};
