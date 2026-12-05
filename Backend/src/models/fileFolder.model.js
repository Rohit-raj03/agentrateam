import mongoose from "mongoose";

export const MAX_FOLDER_DEPTH = 20;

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

const fileFolderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Folder name is required"],
      trim: true,
      maxlength: [120, "Folder name cannot exceed 120 characters"],
    },
    normalizedName: {
      type: String,
      trim: true,
      lowercase: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    parentFolder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FileFolder",
      default: null,
    },
    ancestors: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "FileFolder",
      },
    ],
    depth: {
      type: Number,
      default: 0,
      min: 0,
      max: MAX_FOLDER_DEPTH,
    },
    scope: {
      type: String,
      enum: ["personal", "project"],
      default: "personal",
    },
    category: {
      type: String,
      default: "custom",
      trim: true,
    },
    color: {
      type: String,
      default: "",
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Description cannot exceed 500 characters"],
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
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
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        ret.id = ret._id?.toString();
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

fileFolderSchema.pre("validate", function (next) {
  if (this.name) {
    this.normalizedName = this.name.trim().toLowerCase();
  }
  this.scope = this.project ? "project" : "personal";
  if (!this.visibility) {
    this.visibility = this.project ? "project_members" : "private";
  }
  next();
});

fileFolderSchema.index({ project: 1, parentFolder: 1, isDeleted: 1, normalizedName: 1 });
fileFolderSchema.index({ createdBy: 1, scope: 1, parentFolder: 1, isDeleted: 1 });
fileFolderSchema.index({ ancestors: 1, isDeleted: 1 });
fileFolderSchema.index({ "sharedWith.user": 1, isDeleted: 1 });
fileFolderSchema.index({ starredBy: 1, isDeleted: 1 });
fileFolderSchema.index({ isDeleted: 1, deletedAt: -1 });
fileFolderSchema.index({ name: 1, createdBy: 1 });

const FileFolderModel = mongoose.model("FileFolder", fileFolderSchema);

export default FileFolderModel;
