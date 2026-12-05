import FileActivityModel from "../models/fileActivity.model.js";
import { recordSystemAuditLog } from "./adminMonitoring.service.js";

const SENSITIVE_METADATA_KEYS = new Set([
  "url",
  "signedurl",
  "previewurl",
  "downloadurl",
  "streamurl",
  "token",
  "ptoken",
  "signature",
  "privatekey",
  "secret",
  "password",
  "authorization",
]);

const sanitizeActivityMetadata = (raw = {}) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const clean = {};
  for (const [key, val] of Object.entries(raw)) {
    if (SENSITIVE_METADATA_KEYS.has(key.toLowerCase())) continue;
    if (val && typeof val === "object" && !Array.isArray(val) && !(val instanceof Date)) {
      clean[key] = sanitizeActivityMetadata(val);
    } else {
      clean[key] = val;
    }
  }
  return clean;
};

const SYSTEM_AUDIT_ACTIONS = new Set([
  "FILE_UPLOADED",
  "FILE_VERSION_UPLOADED",
  "FILE_VERSION_RESTORED",
  "FILE_TRASHED",
  "FILE_RESTORED",
  "FILE_PERMANENTLY_DELETED",
  "FOLDER_CREATED",
  "FOLDER_TRASHED",
  "FOLDER_RESTORED",
  "FOLDER_PERMANENTLY_DELETED",
  "PERMISSIONS_CHANGED",
]);

export const recordFileActivity = async ({
  project = null,
  resourceType,
  file = null,
  folder = null,
  resourceName,
  actor,
  action,
  details = "",
  metadata = {},
}) => {
  try {
    if (!actor?._id && !actor?.id) return null;

    const projectId = project?._id || project?.id || project || null;
    const projectName = project?.name || "";
    const fileId = file?._id || file?.id || file || null;
    const folderId = folder?._id || folder?.id || folder || null;
    const safeMetadata = sanitizeActivityMetadata(metadata);

    const activity = await FileActivityModel.create({
      project: projectId,
      projectName,
      resourceType,
      file: fileId,
      folder: folderId,
      resourceName: resourceName || "Untitled",
      actor: actor._id || actor.id,
      actorName: actor.name || actor.username || "Team Member",
      action,
      details: String(details || "").slice(0, 500),
      metadata: safeMetadata,
      timestamp: new Date(),
    });

    if (SYSTEM_AUDIT_ACTIONS.has(action)) {
      await recordSystemAuditLog({
        actor,
        action: `${action.toLowerCase().replace(/_/g, " ")}`,
        resource: resourceName || "Document",
        category: "Files",
        details: String(details || "").slice(0, 500),
        metadata: {
          projectId: projectId ? projectId.toString() : null,
          resourceType,
          ...safeMetadata,
        },
      });
    }

    return activity;
  } catch (err) {
    console.warn("recordFileActivity non-fatal error:", err?.message);
    return null;
  }
};

export default {
  recordFileActivity,
};
