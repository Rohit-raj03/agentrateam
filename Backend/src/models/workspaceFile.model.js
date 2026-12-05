import mongoose from "mongoose";

const permissionFlagsSchema = new mongoose.Schema(
  {
    canView: { type: Boolean },
    canUpload: { type: Boolean },
    canCreateFolder: { type: Boolean },
    canEdit: { type: Boolean },
    canRename: { type: Boolean },
    canMove: { type: Boolean },
    canDelete: { type: Boolean },
    canDownload: { type: Boolean },
    canShare: { type: Boolean },
    canRestore: { type: Boolean },
    canManagePermissions: { type: Boolean },
  },
  { _id: false }
);

const roleOverrideSchema = new mongoose.Schema(
  {
    projectRole: {
      type: String,
      enum: ["Owner", "Admin", "Member", "Viewer"],
      required: true,
    },
    permissions: {
      type: permissionFlagsSchema,
      default: () => ({}),
    },
  },
  { _id: false }
);

const sharedUserSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    permissions: {
      type: permissionFlagsSchema,
      default: () => ({ canView: true, canDownload: true }),
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const workspaceFileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
      maxlength: [255, "File name cannot exceed 255 characters"],
    },
    normalizedName: {
      type: String,
      trim: true,
      lowercase: true,
    },
    originalName: {
      type: String,
      trim: true,
      default: "",
    },
    extension: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    mimeType: {
      type: String,
      default: "application/octet-stream",
      trim: true,
    },
    fileType: {
      type: String,
      enum: [
        "document",
        "pdf",
        "spreadsheet",
        "presentation",
        "image",
        "video",
        "archive",
        "text",
        "other",
      ],
      default: "document",
      trim: true,
    },
    sizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    storageProvider: {
      type: String,
      enum: ["imagekit"],
      default: "imagekit",
    },
    storageFileId: {
      type: String,
      default: "",
      trim: true,
    },
    fileId: {
      type: String,
      default: "",
      trim: true,
    },
    storagePath: {
      type: String,
      default: "",
      trim: true,
    },
    url: {
      type: String,
      required: [true, "File URL is required"],
      trim: true,
    },
    thumbnailUrl: {
      type: String,
      default: "",
      trim: true,
    },
    checksumSha256: {
      type: String,
      default: "",
      trim: true,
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
    // Preserved as legacy string label for backwards compatibility with older documents
    folder: {
      type: String,
      default: "General",
      trim: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Description cannot exceed 1000 characters"],
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    currentVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    versionCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    visibility: {
      type: String,
      enum: ["project_members", "restricted", "private"],
      default: function () {
        return this.project ? "project_members" : "private";
      },
    },
    inheritParentPermissions: {
      type: Boolean,
      default: true,
    },
    roleOverrides: {
      type: [roleOverrideSchema],
      default: [],
    },
    sharedWith: {
      type: [sharedUserSchema],
      default: [],
    },
    starredBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    lastAccessedAt: {
      type: Date,
      default: Date.now,
    },
    lastAccessedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    lastModifiedAt: {
      type: Date,
      default: Date.now,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    deletedReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Deletion reason cannot exceed 500 characters"],
    },
    trashedWithParent: {
      type: Boolean,
      default: false,
    },
    purgeAfter: {
      type: Date,
      default: null,
    },
    scanStatus: {
      type: String,
      enum: ["clean", "pending", "blocked"],
      default: "clean",
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        ret.id = ret._id?.toString();
        ret.storageFileId = ret.storageFileId || ret.fileId || "";
        ret.fileId = ret.fileId || ret.storageFileId || "";
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

workspaceFileSchema.pre("validate", function (next) {
  if (this.name) {
    this.normalizedName = this.name.trim().toLowerCase();
    if (!this.originalName) {
      this.originalName = this.name.trim();
    }
    if (!this.extension && this.name.includes(".")) {
      this.extension = this.name.split(".").pop().toLowerCase().trim();
    }
  }
  if (this.fileId && !this.storageFileId) {
    this.storageFileId = this.fileId;
  } else if (this.storageFileId && !this.fileId) {
    this.fileId = this.storageFileId;
  }
  if (!this.visibility) {
    this.visibility = this.project ? "project_members" : "private";
  }
  if (!this.lastModifiedAt) {
    this.lastModifiedAt = this.updatedAt || this.createdAt || new Date();
  }
  next();
});

workspaceFileSchema.index({ project: 1, folderId: 1, isDeleted: 1, lastModifiedAt: -1 });
workspaceFileSchema.index({ uploadedBy: 1, project: 1, folderId: 1, isDeleted: 1, lastModifiedAt: -1 });
workspaceFileSchema.index({ "sharedWith.user": 1, isDeleted: 1 });
workspaceFileSchema.index({ starredBy: 1, isDeleted: 1 });
workspaceFileSchema.index({ isDeleted: 1, deletedAt: -1 });
workspaceFileSchema.index({ fileId: 1 }, { sparse: true });
workspaceFileSchema.index({ storageFileId: 1 }, { sparse: true });
workspaceFileSchema.index({ fileType: 1, extension: 1 });
workspaceFileSchema.index({ lastAccessedAt: -1 });
workspaceFileSchema.index({ normalizedName: 1 });
workspaceFileSchema.index({ folder: 1 });

const WorkspaceFileModel = mongoose.model("WorkspaceFile", workspaceFileSchema);

export default WorkspaceFileModel;
