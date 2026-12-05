import crypto from "node:crypto";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import config from "../config/config.js";
import { getSignedMediaUrl } from "./imagekit.service.js";
import { sanitizeSvgContent } from "./fileValidation.service.js";

const PREVIEW_MAX_BYTES = 25 * 1024 * 1024; // 25MB max in-memory conversion cap
const TEXT_PREVIEW_MAX_CHARS = 300000;
const SPREADSHEET_MAX_ROWS = 500;
const SPREADSHEET_MAX_COLS = 50;

const getTokenSecret = () =>
  config.ACCESS_TOKEN_SECRET || process.env.ACCESS_TOKEN_SECRET || "zyra-preview-fallback";

/**
 * Generates a short-lived HMAC token scoped to a specific file, user, and action.
 */
export const createPreviewToken = ({
  fileId,
  userId,
  purpose = "preview",
  ttlSeconds = 300,
}) => {
  const exp = Math.floor(Date.now() / 1000) + Math.min(900, Math.max(30, ttlSeconds));
  const payloadObj = {
    fid: String(fileId),
    uid: String(userId),
    p: purpose,
    exp,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
};

export const verifyPreviewToken = (token, expectedFileId = null) => {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return { valid: false, reason: "Invalid preview token format" };
  }
  const [payload, sig] = token.split(".");
  if (!payload || !sig) {
    return { valid: false, reason: "Malformed preview token" };
  }

  const expectedSig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: "Invalid preview token signature" };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return { valid: false, reason: "Preview token expired" };
    }
    if (expectedFileId && String(parsed.fid) !== String(expectedFileId)) {
      return { valid: false, reason: "Preview token file mismatch" };
    }
    return {
      valid: true,
      fileId: parsed.fid,
      userId: parsed.uid,
      purpose: parsed.p || "preview",
    };
  } catch {
    return { valid: false, reason: "Corrupted preview token" };
  }
};

/**
 * Fetches file bytes from storage URL safely (bounded size and timeout).
 */
export const fetchStorageFileBuffer = async (fileUrl, maxBytes = PREVIEW_MAX_BYTES) => {
  const signedUrl = getSignedMediaUrl(fileUrl, { expiresInSeconds: 180 }) || fileUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Preview fetch timed out", "TimeoutError"));
  }, 20000);
  if (typeof timer.unref === "function") timer.unref();

  try {
    const response = await fetch(signedUrl, {
      signal: controller.signal,
    });

    if (!response.ok) {
      await response.body?.cancel?.().catch(() => {});
      const err = new Error(`Failed to fetch file from storage (HTTP ${response.status})`);
      err.statusCode = 502;
      throw err;
    }

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > maxBytes) {
      await response.body?.cancel?.().catch(() => {});
      const err = new Error("File exceeds safe in-browser preview conversion limit (25MB). Please download the file.");
      err.statusCode = 413;
      throw err;
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length > maxBytes) {
      const err = new Error("File exceeds safe in-browser preview conversion limit (25MB). Please download the file.");
      err.statusCode = 413;
      throw err;
    }

    return buffer;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Strips scripts, event handlers, and dangerous URLs from generated HTML previews.
 */
export const sanitizePreviewHtml = (rawHtml = "") => {
  let clean = String(rawHtml || "");
  clean = clean.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  clean = clean.replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "");
  clean = clean.replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, "");
  clean = clean.replace(/<embed[^>]*\/?>/gi, "");
  clean = clean.replace(/<link[^>]*\/?>/gi, "");
  clean = clean.replace(/<meta[^>]*\/?>/gi, "");
  clean = clean.replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "");
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  clean = clean.replace(
    /(href|src|action)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"']*\2/gi,
    '$1="#"'
  );
  return clean;
};

const decodeXmlEntities = (str = "") =>
  String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

/**
 * Extracts readable text from RTF document safely.
 */
export const parseRtfToText = (rtfString = "") => {
  const withoutGroups = rtfString
    .replace(/\{\\\*\\[^}]*\}/g, "")
    .replace(/\\par[d]?\s?/g, "\n")
    .replace(/\\line\s?/g, "\n")
    .replace(/\\tab\s?/g, "\t")
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, code) => {
      const n = Number(code);
      return String.fromCharCode(n < 0 ? n + 65536 : n);
    })
    .replace(/\\[a-z]+-?\d*\s?/gi, "")
    .replace(/[{}]/g, "");

  return withoutGroups
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

/**
 * Extracts readable text runs from legacy binary CFBF (.doc / .ppt) buffers safely as fallback.
 */
export const extractReadableLegacyText = (buffer) => {
  if (!buffer || !Buffer.isBuffer(buffer)) return "";
  const chunks = [];
  // Scan ASCII printable runs >= 6 chars
  const asciiMatches = buffer.toString("latin1").match(/[A-Za-z0-9 ,.;:!?'"()\-_/@#%&+=*\r\n]{6,}/g) || [];
  for (const m of asciiMatches) {
    const cleaned = m.replace(/\s+/g, " ").trim();
    if (
      cleaned.length >= 6 &&
      !/^(Microsoft|Root Entry|WordDocument|SummaryInformation|DocumentSummaryInformation|Times New Roman|Calibri|Arial|PowerPoint Document|Current User)/i.test(cleaned)
    ) {
      chunks.push(cleaned);
    }
  }
  const deduped = [...new Set(chunks)].slice(0, 200);
  return deduped.join("\n");
};

/**
 * Parses PPTX slide XML and speaker notes using JSZip.
 */
export const parsePptxPreview = async (buffer) => {
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      return numA - numB;
    });

  const slides = [];
  for (const slidePath of slideFiles.slice(0, 100)) {
    const slideNum = parseInt(slidePath.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
    const xml = await zip.files[slidePath].async("string");

    // Extract text grouped by paragraph (<a:p>)
    const paragraphs = [];
    const pMatches = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) || [];
    for (const pXml of pMatches) {
      const tMatches = [...pXml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)];
      const line = tMatches.map((m) => decodeXmlEntities(m[1])).join("").trim();
      if (line) {
        paragraphs.push(line);
      }
    }

    // Extract speaker notes if present
    let notes = "";
    const notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    if (zip.files[notesPath]) {
      const notesXml = await zip.files[notesPath].async("string");
      const nMatches = [...notesXml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)];
      notes = nMatches
        .map((m) => decodeXmlEntities(m[1]))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }

    const title = paragraphs[0] || `Slide ${slideNum}`;
    const bullets = paragraphs.slice(1);

    slides.push({
      slideNumber: slideNum,
      title,
      blocks: bullets,
      notes,
    });
  }

  return {
    mode: "presentation",
    totalSlides: slides.length,
    slides,
  };
};

/**
 * Parses spreadsheets (.xls, .xlsx, .csv) into bounded multi-sheet tabular JSON.
 */
export const parseSpreadsheetPreview = (buffer) => {
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: true,
    WTF: false,
  });

  const sheets = (workbook.SheetNames || []).slice(0, 20).map((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const allRows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      blankrows: false,
    });

    const totalRows = allRows.length;
    const totalCols = allRows.reduce(
      (max, r) => Math.max(max, Array.isArray(r) ? r.length : 0),
      0
    );

    const boundedRows = allRows.slice(0, SPREADSHEET_MAX_ROWS).map((row) =>
      (Array.isArray(row) ? row : [])
        .slice(0, SPREADSHEET_MAX_COLS)
        .map((cell) => {
          if (cell instanceof Date) {
            return Number.isNaN(cell.getTime()) ? "" : cell.toISOString().split("T")[0];
          }
          if (cell === null || cell === undefined) return "";
          return String(cell).slice(0, 500);
        })
    );

    return {
      name: sheetName,
      rows: boundedRows,
      totalRows,
      totalCols,
      truncated: totalRows > SPREADSHEET_MAX_ROWS || totalCols > SPREADSHEET_MAX_COLS,
    };
  });

  return {
    mode: "spreadsheet",
    sheets,
  };
};

/**
 * Parses DOCX using mammoth and sanitizes HTML output.
 */
export const parseDocxPreview = async (buffer) => {
  const result = await mammoth.convertToHtml({ buffer });
  const sanitizedHtml = sanitizePreviewHtml(result.value || "");
  return {
    mode: "html_document",
    html: sanitizedHtml,
    warnings: (result.messages || []).map((m) => m.message).slice(0, 10),
  };
};

/**
 * Parses ZIP archive file listing safely without extracting anything.
 */
export const parseZipListingPreview = async (buffer) => {
  const zip = await JSZip.loadAsync(buffer);
  const allNames = Object.keys(zip.files);
  const entries = allNames.slice(0, 300).map((name) => {
    const entry = zip.files[name];
    return {
      name,
      dir: Boolean(entry.dir),
      size: entry._data?.uncompressedSize || 0,
      date: entry.date ? entry.date.toISOString() : null,
    };
  });
  return {
    mode: "archive",
    entries,
    totalEntries: allNames.length,
    truncated: allNames.length > 300,
  };
};

/**
 * Generates safe preview payload for any workspace file.
 */
export const buildFilePreviewPayload = async ({
  file,
  user,
  canDownload = false,
  versionDoc = null,
}) => {
  const target = versionDoc || file;
  const ext = (target.extension || "").toLowerCase();
  const mime = (target.mimeType || "").toLowerCase();
  const fileUrl = target.url;
  const versionParam = versionDoc ? `&version=${versionDoc.versionNumber}` : "";
  const previewToken = createPreviewToken({
    fileId: file._id.toString(),
    userId: user._id.toString(),
    purpose: "stream",
    ttlSeconds: 300,
  });

  const streamUrl = `/api/files/${file._id.toString()}/stream?ptoken=${encodeURIComponent(
    previewToken
  )}${versionParam}`;
  const downloadToken = canDownload
    ? createPreviewToken({
        fileId: file._id.toString(),
        userId: user._id.toString(),
        purpose: "download",
        ttlSeconds: 300,
      })
    : null;
  const downloadUrl = downloadToken
    ? `/api/files/${file._id.toString()}/download?ptoken=${encodeURIComponent(
        downloadToken
      )}${versionParam}`
    : null;

  const signedStorageUrl = getSignedMediaUrl(fileUrl, { expiresInSeconds: 300 });

  const baseInfo = {
    fileId: file._id.toString(),
    name: target.name || file.name,
    extension: ext,
    mimeType: target.mimeType || file.mimeType,
    sizeBytes: target.sizeBytes || file.sizeBytes || 0,
    versionNumber: versionDoc?.versionNumber || file.currentVersion || 1,
    canDownload,
    streamUrl,
    downloadUrl,
  };

  // 1. PDF
  if (ext === "pdf" || mime === "application/pdf") {
    return {
      ...baseInfo,
      mode: "pdf",
      signedUrl: signedStorageUrl,
    };
  }

  // 2. Raster Images
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext) || (mime.startsWith("image/") && ext !== "svg" && !mime.includes("svg"))) {
    return {
      ...baseInfo,
      mode: "image",
      signedUrl: signedStorageUrl,
    };
  }

  // 3. SVG (Sanitized safe inline rendering)
  if (ext === "svg" || mime === "image/svg+xml") {
    const buffer = await fetchStorageFileBuffer(fileUrl, 5 * 1024 * 1024);
    const sanitizedSvg = sanitizeSvgContent(buffer.toString("utf8"));
    return {
      ...baseInfo,
      mode: "svg_sanitized",
      svgContent: sanitizedSvg,
    };
  }

  // 4. Video
  if (["mp4", "webm", "mov"].includes(ext) || mime.startsWith("video/")) {
    return {
      ...baseInfo,
      mode: "video",
      signedUrl: signedStorageUrl,
    };
  }

  // 5. Plain text
  if (ext === "txt" || mime === "text/plain") {
    const buffer = await fetchStorageFileBuffer(fileUrl, 5 * 1024 * 1024);
    const fullText = buffer.toString("utf8");
    const truncated = fullText.length > TEXT_PREVIEW_MAX_CHARS;
    const text = truncated ? fullText.slice(0, TEXT_PREVIEW_MAX_CHARS) : fullText;
    return {
      ...baseInfo,
      mode: "text",
      text,
      lineCount: text.split(/\r?\n/).length,
      truncated,
    };
  }

  // 6. Spreadsheets (.xls, .xlsx, .csv)
  if (["xls", "xlsx", "csv"].includes(ext)) {
    const buffer = await fetchStorageFileBuffer(fileUrl);
    const sheetData = parseSpreadsheetPreview(buffer);
    return {
      ...baseInfo,
      ...sheetData,
    };
  }

  // 7. DOCX
  if (ext === "docx") {
    const buffer = await fetchStorageFileBuffer(fileUrl);
    const docData = await parseDocxPreview(buffer);
    return {
      ...baseInfo,
      ...docData,
    };
  }

  // 8. RTF
  if (ext === "rtf") {
    const buffer = await fetchStorageFileBuffer(fileUrl, 10 * 1024 * 1024);
    const text = parseRtfToText(buffer.toString("utf8"));
    return {
      ...baseInfo,
      mode: "text_document",
      text: text || "Document contains no extractable text.",
    };
  }

  // 9. Legacy DOC
  if (ext === "doc") {
    const buffer = await fetchStorageFileBuffer(fileUrl, 15 * 1024 * 1024);
    const extracted = extractReadableLegacyText(buffer);
    if (!extracted) {
      return {
        ...baseInfo,
        mode: "unsupported",
        message: "Legacy binary .doc formatting cannot be converted cleanly. Download the file to view it locally.",
      };
    }
    return {
      ...baseInfo,
      mode: "legacy_document",
      text: extracted,
      warning: "Legacy .doc binary rendered as extracted text preview. Download for full original formatting.",
    };
  }

  // 10. PPTX
  if (ext === "pptx") {
    const buffer = await fetchStorageFileBuffer(fileUrl);
    const pptData = await parsePptxPreview(buffer);
    return {
      ...baseInfo,
      ...pptData,
    };
  }

  // 11. Legacy PPT
  if (ext === "ppt") {
    const buffer = await fetchStorageFileBuffer(fileUrl, 15 * 1024 * 1024);
    const extracted = extractReadableLegacyText(buffer);
    if (!extracted) {
      return {
        ...baseInfo,
        mode: "unsupported",
        message: "Legacy binary .ppt formatting cannot be rendered in-browser. Download the file to view it locally.",
      };
    }
    const lines = extracted.split("\n");
    const slides = [];
    for (let i = 0; i < lines.length; i += 6) {
      slides.push({
        slideNumber: slides.length + 1,
        title: lines[i] || `Slide ${slides.length + 1}`,
        blocks: lines.slice(i + 1, i + 6),
        notes: "",
      });
    }
    return {
      ...baseInfo,
      mode: "presentation",
      totalSlides: slides.length,
      slides,
      warning: "Legacy .ppt binary extracted to slide text preview. Download for full visual slides.",
    };
  }

  // 12. ZIP archive contents listing
  if (ext === "zip") {
    const buffer = await fetchStorageFileBuffer(fileUrl, 25 * 1024 * 1024);
    const zipData = await parseZipListingPreview(buffer);
    return {
      ...baseInfo,
      ...zipData,
    };
  }

  return {
    ...baseInfo,
    mode: "unsupported",
    message: `Preview is not supported for .${ext.toUpperCase() || "this"} files. Use Download to open locally.`,
  };
};

export default {
  createPreviewToken,
  verifyPreviewToken,
  fetchStorageFileBuffer,
  sanitizePreviewHtml,
  parseRtfToText,
  extractReadableLegacyText,
  parsePptxPreview,
  parseSpreadsheetPreview,
  parseDocxPreview,
  parseZipListingPreview,
  buildFilePreviewPayload,
};
