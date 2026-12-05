import mongoose from "mongoose";

const fileUploadSessionSchema = new mongoose.Schema(
  {
    sessionToken: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FileFolder",
      default: null,
    },
    targetFileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkspaceFile",
      default: null,
    },
    mode: {
      type: String,
      enum: ["direct", "chunked"],
      default: "direct",
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    uniqueFileName: {
      type: String,
      required: true,
      trim: true,
    },
    extension: {
      type: String,
      required: true,
      lowercase: true,
    },
    declaredMimeType: {
      type: String,
      default: "application/octet-stream",
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    totalChunks: {
      type: Number,
      default: 1,
    },
    receivedChunks: {
      type: [Number],
      default: [],
    },
    tempDir: {
      type: String,
      default: "",
    },
    storageFolderPath: {
      type: String,
      default: "/general",
    },
    duplicatePolicy: {
      type: String,
      enum: ["keep_both", "replace", "skip"],
      default: "keep_both",
    },
    changeNote: {
      type: String,
      default: "",
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ["initialized", "uploading", "completed", "aborted"],
      default: "initialized",
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 2 * 60 * 60 * 1000),
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const FileUploadSessionModel = mongoose.model(
  "FileUploadSession",
  fileUploadSessionSchema
);

export default FileUploadSessionModel;
