import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import config from "../config/config.js";
import { getImageKitClient, isImageKitConfigured } from "../config/imagekit.js";

/**
 * Supported root folders for application media & documents
 */
export const MEDIA_FOLDERS = Object.freeze({
  PROFILES: "/profiles",
  TEAMS: "/teams",
  PROJECTS: "/projects",
  ATTACHMENTS: "/attachments",
  GENERAL: "/general",
  DOCUMENTS: "/documents",
  PROJECT_DOCS: "/project-docs",
});

/**
 * Sanitizes and generates a collision-resistant unique filename
 * @param {string} originalName - Original filename from client
 * @param {string} prefix - Optional prefix (e.g. 'avatar', 'logo')
 * @returns {string} Sanitized unique filename
 */
export const generateUniqueFileName = (
  originalName = "image.jpg",
  prefix = "",
) => {
  const extension = (path.extname(originalName) || ".jpg").toLowerCase();
  const baseName = path
    .basename(originalName, extension)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 32);

  const timestamp = Date.now();
  const entropy = crypto.randomBytes(6).toString("hex");
  const cleanPrefix = prefix
    ? `${prefix.replace(/[^a-zA-Z0-9_-]/g, "_")}_`
    : "";

  return `${cleanPrefix}${baseName || "media"}_${timestamp}_${entropy}${extension}`;
};

/**
 * Upload an image/document buffer to ImageKit (preserves existing contract)
 */
export const uploadImage = async ({
  buffer,
  originalName = "upload.jpg",
  mimeType = "image/jpeg",
  folder = MEDIA_FOLDERS.GENERAL,
  tags = [],
  customFileName = null,
}) => {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error(
      "Invalid file buffer: buffer is required and must be a Buffer instance",
    );
  }

  const client = getImageKitClient();
  const fileName = customFileName || generateUniqueFileName(originalName);

  // Convert buffer to base64 data string supported across all ImageKit SDK versions
  const base64File = buffer.toString("base64");

  try {
    const uploadParams = {
      file: base64File,
      fileName,
      folder,
      tags: Array.isArray(tags) ? tags : [tags],
      useUniqueFileName: false, // We ensure cryptographic uniqueness ourselves
    };

    const response = await client.files.upload(uploadParams);

    return {
      url: response.url,
      fileId: response.fileId,
      name: response.name,
      size: response.size,
      filePath: response.filePath,
      thumbnailUrl: response.thumbnailUrl || response.url,
      height: response.height,
      width: response.width,
    };
  } catch (error) {
    console.error("ImageKit Upload Failure:", error?.message || error);
    const customError = new Error(
      `ImageKit upload failed: ${error?.message || "Internal third-party media error"}`,
    );
    customError.statusCode = error?.status || error?.statusCode || 502;
    customError.originalError = error;
    throw customError;
  }
};

/**
 * Stream a file from disk (or buffer fallback) to ImageKit without loading large files completely into memory.
 */
export const uploadFileStream = async ({
  filePath = null,
  buffer = null,
  originalName = "document",
  folder = MEDIA_FOLDERS.DOCUMENTS,
  tags = [],
  customFileName = null,
  isPrivateFile = false,
}) => {
  if (!filePath && (!buffer || !Buffer.isBuffer(buffer))) {
    throw new Error("Either filePath or buffer is required for uploadFileStream");
  }

  const client = getImageKitClient();
  const fileName = customFileName || generateUniqueFileName(originalName);
  const uploadSource = filePath
    ? fs.createReadStream(filePath)
    : buffer.toString("base64");

  try {
    const uploadParams = {
      file: uploadSource,
      fileName,
      folder,
      tags: Array.isArray(tags) ? tags.slice(0, 20) : [tags],
      useUniqueFileName: false,
      ...(isPrivateFile ? { isPrivateFile: true } : {}),
    };

    const response = await client.files.upload(uploadParams);

    return {
      url: response.url,
      fileId: response.fileId,
      name: response.name,
      size: response.size,
      filePath: response.filePath,
      thumbnailUrl: response.thumbnailUrl || response.url,
      height: response.height,
      width: response.width,
    };
  } catch (error) {
    console.error("ImageKit Stream Upload Failure:", error?.message || error);
    const customError = new Error(
      `ImageKit upload failed: ${error?.message || "Internal third-party media error"}`,
    );
    customError.statusCode = error?.status || error?.statusCode || 502;
    customError.originalError = error;
    throw customError;
  } finally {
    if (uploadSource && typeof uploadSource.destroy === "function") {
      // Absorb late fs.open ENOENT if caller unlinks temp file right after early failure
      if (uploadSource.listenerCount("error") === 0) {
        uploadSource.on("error", () => {});
      }
      if (!uploadSource.destroyed && !uploadSource.closed) {
        uploadSource.destroy();
      }
    }
  }
};

/**
 * Generate short-lived client-side ImageKit upload authentication parameters.
 * Never exposes IMAGEKIT_PRIVATE_KEY.
 */
export const getClientUploadAuth = (expireSeconds = 1800) => {
  if (!isImageKitConfigured() || !config.IMAGEKIT_PUBLIC_KEY || !config.IMAGEKIT_URL_ENDPOINT) {
    return null;
  }
  const client = getImageKitClient();
  const safeExpireSeconds = Math.min(3600, Math.max(60, Number(expireSeconds) || 1800));
  const expire = Math.floor(Date.now() / 1000) + safeExpireSeconds;
  const auth = client.helper.getAuthenticationParameters(undefined, expire);
  return {
    ...auth,
    publicKey: config.IMAGEKIT_PUBLIC_KEY,
    urlEndpoint: config.IMAGEKIT_URL_ENDPOINT,
  };
};

/**
 * Generate a short-lived signed ImageKit URL for protected viewing/previews.
 */
export const getSignedMediaUrl = (urlOrPath, { expiresInSeconds = 300, transformation = undefined } = {}) => {
  if (!urlOrPath || typeof urlOrPath !== "string") return "";
  if (!isImageKitConfigured() || !config.IMAGEKIT_URL_ENDPOINT) {
    return urlOrPath;
  }

  try {
    const client = getImageKitClient();
    const signedUrl = client.helper.buildSrc({
      urlEndpoint: config.IMAGEKIT_URL_ENDPOINT,
      src: urlOrPath,
      signed: true,
      expiresIn: Math.max(30, Number(expiresInSeconds) || 300),
      ...(transformation ? { transformation } : {}),
    });
    return signedUrl || urlOrPath;
  } catch (err) {
    console.warn("Failed to sign ImageKit URL, falling back:", err?.message);
    return urlOrPath;
  }
};

/**
 * Retrieve verified asset details from ImageKit by fileId.
 */
export const getImageKitFileDetails = async (fileId) => {
  if (!fileId || !isImageKitConfigured()) return null;
  const client = getImageKitClient();
  if (!client?.files || typeof client.files.get !== "function") return null;
  try {
    return await client.files.get(String(fileId).trim());
  } catch (err) {
    return null;
  }
};

/**
 * Delete a media file from ImageKit using its fileId
 * Idempotent: Does not throw if the file has already been deleted
 * @param {string} fileId - ImageKit unique file ID
 * @returns {Promise<{ success: boolean, message: string }>}
 */
export const deleteImage = async (fileId) => {
  if (!fileId || typeof fileId !== "string" || !fileId.trim()) {
    return {
      success: true,
      message: "No fileId provided, deletion skipped",
    };
  }

  const client = getImageKitClient();

  try {
    await client.files.delete(fileId.trim());
    return {
      success: true,
      message: "File deleted successfully from ImageKit",
    };
  } catch (error) {
    // Treat 404 Not Found as idempotent success (already deleted)
    if (
      error?.status === 404 ||
      error?.statusCode === 404 ||
      error?.name === "NotFoundError"
    ) {
      console.warn(
        `ℹ️ ImageKit fileId ${fileId} was already deleted or not found.`,
      );
      return {
        success: true,
        message: "File was already deleted or not found in ImageKit",
      };
    }

    console.error(
      `❌ Failed to delete ImageKit fileId [${fileId}]:`,
      error?.message || error,
    );
    const deleteError = new Error(
      `ImageKit deletion failed for fileId ${fileId}: ${error?.message || "Unknown error"}`,
    );
    deleteError.statusCode = error?.status || error?.statusCode || 502;
    throw deleteError;
  }
};

/**
 * Fire-and-forget safe cleanup helper
 * Never throws an unhandled rejection, useful for orphan rollback or background cleanup
 * @param {string} fileId
 */
export const safeCleanupFile = async (fileId) => {
  if (!fileId) return;
  try {
    await deleteImage(fileId);
  } catch (err) {
    console.warn(
      `⚠️ [Cleanup Failed]: Unable to clean up ImageKit file [${fileId}]:`,
      err?.message,
    );
  }
};

export default {
  MEDIA_FOLDERS,
  generateUniqueFileName,
  uploadImage,
  uploadFileStream,
  getClientUploadAuth,
  getSignedMediaUrl,
  getImageKitFileDetails,
  deleteImage,
  safeCleanupFile,
};
