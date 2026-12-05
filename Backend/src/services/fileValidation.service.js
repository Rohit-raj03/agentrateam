import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Supported extensions & MIME mappings for ZYRA File Management System
 */
export const WORKSPACE_ALLOWED_EXTENSIONS = Object.freeze([
  // Documents
  "pdf",
  "doc",
  "docx",
  "txt",
  "rtf",
  // Spreadsheets
  "xls",
  "xlsx",
  "csv",
  // Presentations
  "ppt",
  "pptx",
  // Images
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "svg",
  // Videos
  "mp4",
  "webm",
  "mov",
  // Archives
  "zip",
]);

export const WORKSPACE_EXTENSION_MIME_MAP = Object.freeze({
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "application/zip",
    "application/x-zip-compressed",
  ],
  txt: ["text/plain"],
  rtf: ["application/rtf", "text/rtf", "text/plain"],
  xls: ["application/vnd.ms-excel"],
  xlsx: [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "application/zip",
    "application/x-zip-compressed",
  ],
  csv: [
    "text/csv",
    "application/csv",
    "text/comma-separated-values",
    "text/plain",
    "application/vnd.ms-excel",
  ],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.ms-powerpoint",
    "application/zip",
    "application/x-zip-compressed",
  ],
  png: ["image/png"],
  jpg: ["image/jpeg", "image/jpg"],
  jpeg: ["image/jpeg", "image/jpg"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  svg: ["image/svg+xml", "text/xml", "application/xml", "text/plain"],
  mp4: ["video/mp4", "application/mp4"],
  webm: ["video/webm"],
  mov: ["video/quicktime", "video/mp4"],
  zip: ["application/zip", "application/x-zip-compressed", "multipart/x-zip"],
});

export const BLOCKED_DANGEROUS_EXTENSIONS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "ps1",
  "sh",
  "msi",
  "scr",
  "vbs",
  "js",
  "mjs",
  "cjs",
  "html",
  "htm",
  "xhtml",
  "php",
  "asp",
  "aspx",
  "jsp",
  "jar",
  "com",
  "pif",
]);

/**
 * Sanitizes filenames against path traversal, control bytes, and invalid characters.
 */
export const sanitizeDisplayFileName = (rawName = "") => {
  const base = path.basename(String(rawName || "").replace(/\\/g, "/"));
  const cleaned = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, "_")
    .replace(/\.\.+/g, ".")
    .trim();
  return cleaned.slice(0, 220) || "untitled";
};

export const sanitizeFolderName = (rawName = "") => {
  const cleaned = String(rawName || "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1f\x7f]/g, "")
    .trim();
  if (!cleaned) return { valid: false, reason: "Folder name is required" };
  if (cleaned === "." || cleaned === ".." || /[\\/]/.test(cleaned)) {
    return {
      valid: false,
      reason: "Folder name cannot contain path separators or traversal sequences",
    };
  }
  if (cleaned.length > 120) {
    return {
      valid: false,
      reason: "Folder name cannot exceed 120 characters",
    };
  }
  return { valid: true, name: cleaned };
};

export const getFileExtension = (fileName = "") => {
  const clean = sanitizeDisplayFileName(fileName);
  const idx = clean.lastIndexOf(".");
  if (idx <= 0 || idx === clean.length - 1) return "";
  return clean.slice(idx + 1).toLowerCase();
};

/**
 * Categorizes workspace file type for UI icons & filtering.
 */
export const getWorkspaceFileCategory = (mimeType = "", originalName = "") => {
  const mime = String(mimeType || "").toLowerCase();
  const ext = getFileExtension(originalName);

  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext)) {
    return "image";
  }
  if (mime.startsWith("video/") || ["mp4", "webm", "mov"].includes(ext)) {
    return "video";
  }
  if (ext === "pdf" || mime === "application/pdf") {
    return "pdf";
  }
  if (
    ["xls", "xlsx", "csv"].includes(ext) ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    mime.includes("csv")
  ) {
    return "spreadsheet";
  }
  if (
    ["ppt", "pptx"].includes(ext) ||
    mime.includes("powerpoint") ||
    mime.includes("presentation")
  ) {
    return "presentation";
  }
  if (["doc", "docx", "rtf"].includes(ext) || mime.includes("word") || mime.includes("rtf")) {
    return "document";
  }
  if (ext === "txt" || mime === "text/plain") {
    return "text";
  }
  if (ext === "zip" || mime.includes("zip")) {
    return "archive";
  }
  return "other";
};

/**
 * Strips potentially dangerous active scripting elements from SVG payloads.
 */
export const sanitizeSvgContent = (svgString = "") => {
  let clean = String(svgString || "");
  // Remove XML external entity / DOCTYPE declarations
  clean = clean.replace(/<!DOCTYPE[^>]*>/gi, "");
  clean = clean.replace(/<!ENTITY[^>]*>/gi, "");
  // Remove active tags
  clean = clean.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  clean = clean.replace(/<script[^>]*\/?>/gi, "");
  clean = clean.replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "");
  clean = clean.replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "");
  clean = clean.replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, "");
  clean = clean.replace(/<embed[^>]*\/?>/gi, "");
  clean = clean.replace(/<use[^>]*href\s*=\s*["']\s*https?:[^>]*>/gi, "");
  // Remove inline event handlers (onload, onclick, onerror, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  // Remove javascript:/vbscript:/data:text/html URIs in href/xlink:href/src/style
  clean = clean.replace(
    /((?:xlink:)?href|src|action|formaction)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
    '$1=""'
  );
  clean = clean.replace(/url\(\s*["']?\s*(?:javascript|vbscript):[^)]*\)/gi, "none");
  return clean;
};

/**
 * Reads only the leading N bytes of a file from disk without loading the full file in RAM.
 */
export const readFileHeaderSlice = async (filePath, byteCount = 8192) => {
  const handle = await fs.promises.open(filePath, "r");
  try {
    const stat = await handle.stat();
    const len = Math.min(stat.size, byteCount);
    const buffer = Buffer.alloc(len);
    const { bytesRead } = await handle.read(buffer, 0, len, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
};

/**
 * Computes SHA-256 hash using streaming so large files never fill RAM.
 */
export const computeFileSha256Stream = (filePath) =>
  new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });

const hasExecutableBinaryPrefix = (buffer) => {
  if (!buffer || buffer.length < 4) return false;
  // Windows PE MZ
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) return true;
  // Linux ELF
  if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) return true;
  // Mach-O
  if (
    (buffer[0] === 0xfe && buffer[1] === 0xed && buffer[2] === 0xfa && (buffer[3] === 0xce || buffer[3] === 0xcf)) ||
    (buffer[0] === 0xcf && buffer[1] === 0xfa && buffer[2] === 0xed && buffer[3] === 0xfe)
  ) {
    return true;
  }
  return false;
};

/**
 * Detects & verifies file signature (Magic Bytes) for all workspace file formats.
 */
export const detectWorkspaceFileSignature = (
  buffer,
  originalName = "",
  declaredMime = ""
) => {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 2) {
    return null;
  }

  if (hasExecutableBinaryPrefix(buffer)) {
    return null;
  }

  const ext = getFileExtension(originalName);
  if (!WORKSPACE_ALLOWED_EXTENSIONS.includes(ext) || BLOCKED_DANGEROUS_EXTENSIONS.has(ext)) {
    return null;
  }

  // 1. JPEG: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // 3. GIF: GIF87a / GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }

  // 4. WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  // 5. SVG (XML text starting with <svg or <?xml ... <svg)
  if (ext === "svg") {
    const headStr = buffer.toString("utf8", 0, Math.min(buffer.length, 4096)).trimStart();
    if (/<svg[\s>]/i.test(headStr) || (/^<\?xml/i.test(headStr) && /<svg/i.test(headStr))) {
      return "image/svg+xml";
    }
    return null;
  }

  // 6. PDF: %PDF
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return "application/pdf";
  }

  // 7. ZIP / OOXML (PK..)
  const isZip =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08);

  if (isZip) {
    if (ext === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (ext === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (ext === "pptx") return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    if (ext === "zip") return "application/zip";
    return null;
  }

  // 8. Legacy CFBF / OLE2 (DOC, XLS, PPT)
  if (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  ) {
    if (ext === "doc") return "application/msword";
    if (ext === "xls") return "application/vnd.ms-excel";
    if (ext === "ppt") return "application/vnd.ms-powerpoint";
    return null;
  }

  // 9. RTF: {\rtf
  if (ext === "rtf") {
    const head = buffer.toString("utf8", 0, Math.min(buffer.length, 32)).trimStart();
    if (head.startsWith("{\\rtf")) {
      return "application/rtf";
    }
    return null;
  }

  // 10. MP4 / MOV: ISO Base Media File Format ('ftyp' at offset 4, or QuickTime 'moov'/'wide'/'free'/'mdat' at offset 4)
  if (buffer.length >= 12 && (ext === "mp4" || ext === "mov")) {
    const atom = buffer.toString("ascii", 4, 8);
    if (["ftyp", "moov", "mdat", "wide", "free", "skip", "pnot"].includes(atom)) {
      return ext === "mov" ? "video/quicktime" : "video/mp4";
    }
    return null;
  }

  // 11. WebM: EBML header 1A 45 DF A3
  if (
    ext === "webm" &&
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return "video/webm";
  }

  // 12. Plain Text & CSV
  if (ext === "txt" || ext === "csv") {
    const sampleSize = Math.min(buffer.length, 1024);
    let nullBytes = 0;
    for (let i = 0; i < sampleSize; i++) {
      if (buffer[i] === 0x00) nullBytes++;
    }
    if (nullBytes > 1) return null;
    return ext === "csv" ? "text/csv" : "text/plain";
  }

  return null;
};

/**
 * Lightweight malware/safety scan on file header & sanitized content.
 */
export const scanFileSafety = ({ buffer, originalName, declaredMime }) => {
  const safeName = sanitizeDisplayFileName(originalName);
  const ext = getFileExtension(safeName);

  if (!ext || BLOCKED_DANGEROUS_EXTENSIONS.has(ext) || !WORKSPACE_ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      clean: false,
      status: "blocked",
      reason: `Blocked unsupported or potentially unsafe file extension '.${ext || "unknown"}'`,
    };
  }

  if (hasExecutableBinaryPrefix(buffer)) {
    return {
      clean: false,
      status: "blocked",
      reason: "Executable binary signature detected and blocked",
    };
  }

  const verifiedMime = detectWorkspaceFileSignature(buffer, safeName, declaredMime);
  if (!verifiedMime) {
    return {
      clean: false,
      status: "blocked",
      reason: `File signature does not match authentic .${ext.toUpperCase()} content`,
    };
  }

  const expectedMimes = WORKSPACE_EXTENSION_MIME_MAP[ext] || [];
  if (expectedMimes.length > 0 && !expectedMimes.includes(verifiedMime)) {
    return {
      clean: false,
      status: "blocked",
      reason: `Extension-to-MIME parity check failed for .${ext}`,
    };
  }

  return {
    clean: true,
    status: "clean",
    verifiedMime,
    fileCategory: getWorkspaceFileCategory(verifiedMime, safeName),
    safeName,
    ext,
  };
};

export default {
  WORKSPACE_ALLOWED_EXTENSIONS,
  WORKSPACE_EXTENSION_MIME_MAP,
  BLOCKED_DANGEROUS_EXTENSIONS,
  sanitizeDisplayFileName,
  sanitizeFolderName,
  getFileExtension,
  getWorkspaceFileCategory,
  sanitizeSvgContent,
  readFileHeaderSlice,
  computeFileSha256Stream,
  detectWorkspaceFileSignature,
  scanFileSafety,
};
